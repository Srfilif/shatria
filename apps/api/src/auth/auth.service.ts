import crypto from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { User } from '@prisma/client';
import { accountPayload } from '../common/payload';
import { ApiError, unauthorized } from '../common/api-error';
import { normalizeEmail, optionalString, requireRawString, requireString } from '../common/validation';
import { DEFAULT_LOADOUT, FREE_ITEMS, STARTER_COINS } from '../domain/catalogue';
import { computeReputation } from '../domain/economy';
import { MailService } from '../mail/mail.service';
import {
  emailChangeEmail,
  emailChangedNoticeEmail,
  passwordChangedEmail,
  passwordResetEmail,
  verificationEmail,
} from '../mail/templates';
import { PrismaService } from '../prisma/prisma.service';
import type {
  ChangePasswordDto,
  EmailChangeDto,
  LoginDto,
  MfaLoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './dto';
import { assertPasswordPolicy } from './password-policy';
import { issueAuthToken, consumeAuthToken } from './auth-tokens';
import { MfaService } from './mfa.service';
import type { SessionMeta } from './request-meta';
import {
  SESSION_ABSOLUTE_TTL_MS,
  SESSION_COOKIE,
  SESSION_TTL_MS,
  SESSION_TOUCH_INTERVAL_MS,
  dummyPasswordHash,
  hashPassword,
  hashToken,
  verifyPassword,
} from './passwords';
import type { Request, Response as ExpressResponse } from 'express';

export interface IssuedSession {
  token: string;
  /** Idle expiry: moves forward with activity. */
  expiresAt: Date;
  /** Hard cap: never moves. */
  absoluteExpiresAt: Date;
}

/** States that cannot sign in, whatever the password is. */
const BLOCKED_STATUSES = new Set(['suspended', 'banned', 'deleted', 'pending_deletion']);

@Injectable()
export class AuthService {
  private readonly logger = new Logger('Auth');
  private readonly secureCookie = process.env.COOKIE_SECURE === 'true';

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly mfa: MfaService,
  ) {}

  async register(dto: RegisterDto) {
    const email = normalizeEmail(dto.email);
    const password = assertPasswordPolicy(dto.password, email);
    const requestedName = optionalString(dto.displayName, 24);
    const displayName = requestedName || email.split('@')[0].slice(0, 24);
    if (displayName.length < 2) {
      throw new ApiError(400, 'invalid_display_name', 'Display name must be at least 2 characters.');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      // Registration cannot answer generically and still tell the user which
      // email is free. The verification flow already prevents account takeover.
      throw new ApiError(409, 'email_taken', 'An account with that email already exists.');
    }

    const hash = await hashPassword(password);
    const userId = crypto.randomUUID();
    const at = new Date();
    const reputation = computeReputation({
      gamesPlayed: 0,
      wins: 0,
      lessonsCompleted: 0,
      tacticsSolved: 0,
    });

    try {
      await this.prisma.$transaction(async tx => {
        await tx.user.create({
          data: {
            id: userId,
            email,
            passwordHash: hash,
            passwordSalt: '',
            displayName,
            avatar: '♟',
            role: 'learner',
            status: 'pending_verification',
            createdAt: at,
            updatedAt: at,
          },
        });

        await tx.userProfile.create({
          data: { userId, displayName, avatar: '♟', createdAt: at, updatedAt: at },
        });
        await tx.userPreferences.create({ data: { userId, updatedAt: at } });
        await tx.userPrivacySettings.create({ data: { userId, updatedAt: at } });
        await tx.userEmail.create({
          data: {
            id: crypto.randomUUID(),
            userId,
            email,
            isPrimary: true,
            createdAt: at,
            updatedAt: at,
          },
        });

        await tx.account.create({
          data: {
            userId,
            coins: STARTER_COINS,
            reputation,
            updatedAt: at,
          },
        });

        await tx.loadout.create({ data: { userId, ...DEFAULT_LOADOUT } });

        await tx.inventoryItem.createMany({
          data: FREE_ITEMS.map(itemId => ({ userId, itemId, acquiredAt: at })),
        });

        await tx.ledgerEntry.create({
          data: { userId, kind: 'welcome', xp: 0, coins: STARTER_COINS, createdAt: at },
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(409, 'email_taken', 'An account with that email already exists.');
      }
      throw error;
    }

    const token = await this.sendVerification(userId, email, displayName, 'en');
    return {
      verificationRequired: true,
      email,
      ...(token ? { devToken: token } : {}),
    };
  }

  async login(dto: LoginDto, meta: SessionMeta) {
    const identifier = requireString(
      dto.identifier ?? dto.email,
      'email',
      { min: 1, max: 200 },
    );
    const password = requireRawString(dto.password, 'password', { min: 1, max: 128 });
    const lookup = identifier.includes('@')
      ? { email: normalizeEmail(identifier) }
      : { handle: identifier.replace(/^@/, '').toLowerCase() };

    const user = await this.prisma.user.findUnique({ where: lookup });
    if (!user) {
      // Equal cost for unknown identifiers: a fast reply would reveal which
      // emails or handles exist.
      await verifyPassword(password, await dummyPasswordHash());
      throw invalidCredentials();
    }

    const check = await verifyPassword(password, user.passwordHash, user.passwordSalt);
    if (!check.ok) throw invalidCredentials();

    if (user.disabledAt || BLOCKED_STATUSES.has(user.status)) {
      throw new ApiError(403, 'account_suspended', 'This account is suspended. Contact an administrator.');
    }
    if (user.status === 'pending_verification' || !user.emailVerifiedAt) {
      throw new ApiError(
        403,
        'email_not_verified',
        'Verify your email before signing in. You can request a new link.',
      );
    }

    const at = new Date();
    const rehashed = check.needsRehash;
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: at,
        ...(rehashed ? { passwordHash: await hashPassword(password), passwordSalt: '' } : {}),
      },
    });
    if (rehashed) this.logger.log(`Rehashed password with Argon2id for ${user.id}.`);

    // Second factor: the password is correct but no session exists yet. The
    // short-lived token identifies this sign-in attempt only.
    if (await this.mfa.isEnabled(user.id)) {
      const challenge = await issueAuthToken(this.prisma, {
        userId: user.id,
        type: 'mfa_challenge',
        ipHash: meta.ipHash,
      });
      return {
        mfaRequired: true as const,
        challenge: challenge.token,
        expiresAt: challenge.expiresAt,
      };
    }

    const session = await this.issueSession(user.id, meta);
    return { session, payload: await accountPayload(this.prisma, user.id) };
  }

  /**
   * Complete a sign-in that asked for the second factor. A mistyped code does
   * not burn the challenge; the rate limit bounds the attempts and a valid
   * code is still required.
   */
  async verifyMfaLogin(dto: MfaLoginDto, meta: SessionMeta) {
    const rawToken = requireString(dto.challenge, 'challenge', { min: 20, max: 128 });
    const tokenHash = hashToken(rawToken);
    const pending = await this.prisma.authToken.findUnique({ where: { tokenHash } });
    if (
      !pending ||
      pending.type !== 'mfa_challenge' ||
      pending.consumedAt ||
      pending.expiresAt.getTime() <= Date.now()
    ) {
      throw invalidToken('The sign-in challenge is invalid or has expired. Sign in again.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: pending.userId } });
    if (!user) throw invalidToken('The sign-in challenge is invalid or has expired. Sign in again.');
    if (user.disabledAt || BLOCKED_STATUSES.has(user.status)) {
      throw new ApiError(403, 'account_suspended', 'This account is suspended. Contact an administrator.');
    }

    if (!(await this.mfa.verify(user.id, dto.code))) {
      throw new ApiError(401, 'invalid_mfa_code', 'That code is not valid.');
    }

    const consumed = await consumeAuthToken(this.prisma, {
      token: rawToken,
      type: 'mfa_challenge',
    });
    if (!consumed) {
      throw invalidToken('The sign-in challenge is invalid or has expired. Sign in again.');
    }

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const session = await this.issueSession(user.id, meta);
    return { session, payload: await accountPayload(this.prisma, user.id) };
  }

  async me(userId: string) {
    return accountPayload(this.prisma, userId);
  }

  async logout(tokenHash: string | null): Promise<void> {
    if (tokenHash) {
      await this.prisma.session.deleteMany({ where: { tokenHash } });
    }
  }

  /**
   * Consume a verification link. The account becomes active and every pending
   * address of that account is marked verified. No session is opened: the
   * player signs in afterwards.
   */
  async verifyEmail(token: string): Promise<{ ok: true; email: string }> {
    const consumed = await consumeAuthToken(this.prisma, { token, type: 'email_verification' });
    if (!consumed) throw invalidToken('That verification link is invalid or has expired.');

    const at = new Date();
    const user = await this.prisma.$transaction(async tx => {
      const updated = await tx.user.update({
        where: { id: consumed.userId },
        data: { emailVerifiedAt: at },
      });
      // Only a pending account becomes active; a suspension is not undone by
      // clicking an old link.
      if (updated.status === 'pending_verification') {
        await tx.user.update({ where: { id: consumed.userId }, data: { status: 'active' } });
      }
      await tx.userEmail.updateMany({
        where: { userId: consumed.userId, verifiedAt: null },
        data: { verifiedAt: at, updatedAt: at },
      });
      await tx.userProfile.updateMany({
        where: { userId: consumed.userId },
        data: { updatedAt: at },
      });
      return updated;
    });

    return { ok: true, email: user.email };
  }

  /** Always answers the same way: this endpoint must not reveal accounts. */
  async resendVerification(emailInput: unknown): Promise<{ devToken?: string }> {
    let email: string;
    try {
      email = normalizeEmail(emailInput);
    } catch {
      return {};
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerifiedAt || BLOCKED_STATUSES.has(user.status)) return {};

    const locale = await this.preferredLocale(user.id);
    const token = await this.sendVerification(user.id, user.email, user.displayName, locale);
    return token ? { devToken: token } : {};
  }

  /** Same generic answer for known and unknown addresses. */
  async requestPasswordReset(emailInput: unknown): Promise<{ devToken?: string }> {
    let email: string;
    try {
      email = normalizeEmail(emailInput);
    } catch {
      return {};
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status === 'banned' || user.status === 'deleted') return {};

    const locale = await this.preferredLocale(user.id);
    const { token } = await issueAuthToken(this.prisma, {
      userId: user.id,
      type: 'password_reset',
      ipHash: null,
    });
    const url = `${this.appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
    try {
      await this.mail.send({
        to: user.email,
        ...passwordResetEmail({ locale, displayName: user.displayName, url }),
      });
    } catch (error) {
      this.logger.error(`Password reset email failed for ${user.id}: ${describe(error)}`);
    }
    return this.exposeDevToken() ? { devToken: token } : {};
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ ok: true }> {
    const rawToken = requireString(dto.token, 'token', { min: 20, max: 128 });

    // Read the row first only to apply the policy against the owner's email;
    // the consume below is the atomic step.
    const tokenHash = hashToken(rawToken);
    const pending = await this.prisma.authToken.findUnique({ where: { tokenHash } });
    if (!pending || pending.type !== 'password_reset' || pending.consumedAt) {
      throw invalidToken('That reset link is invalid or has expired.');
    }
    const owner = await this.prisma.user.findUnique({ where: { id: pending.userId } });
    if (!owner) throw invalidToken('That reset link is invalid or has expired.');
    const password = assertPasswordPolicy(dto.password, owner.email);

    const consumed = await consumeAuthToken(this.prisma, { token: rawToken, type: 'password_reset' });
    if (!consumed) throw invalidToken('That reset link is invalid or has expired.');

    const hash = await hashPassword(password);
    const at = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: consumed.userId },
        data: { passwordHash: hash, passwordSalt: '', passwordChangedAt: at },
      }),
      this.prisma.session.deleteMany({ where: { userId: consumed.userId } }),
    ]);

    this.notifyPasswordChanged(consumed.userId).catch(error =>
      this.logger.error(`Password change notice failed for ${consumed.userId}: ${describe(error)}`),
    );
    return { ok: true };
  }

  /**
   * Signed-in password change. The current password is the reauthentication.
   * Other sessions stop working; the caller keeps the current one.
   */
  async changePassword(
    userId: string,
    currentTokenHash: string,
    dto: ChangePasswordDto,
  ): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw unauthorized();

    const current = requireRawString(dto.currentPassword, 'currentPassword', { min: 1, max: 128 });
    const check = await verifyPassword(current, user.passwordHash, user.passwordSalt);
    if (!check.ok) {
      throw new ApiError(401, 'invalid_credentials', 'The current password is incorrect.');
    }

    const next = assertPasswordPolicy(dto.newPassword, user.email);
    if (next === current) {
      throw new ApiError(400, 'same_password', 'The new password must be different.');
    }

    const hash = await hashPassword(next);
    const at = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: hash, passwordSalt: '', passwordChangedAt: at },
      }),
      this.prisma.session.deleteMany({
        where: { userId: user.id, tokenHash: { not: currentTokenHash } },
      }),
    ]);

    this.notifyPasswordChanged(user.id).catch(error =>
      this.logger.error(`Password change notice failed for ${user.id}: ${describe(error)}`),
    );
    return { ok: true };
  }

  /**
   * Ask for a new address. The password is the reauthentication; the link
   * goes to the NEW address only, so a mistyped address cannot move the
   * account. Nothing changes yet.
   */
  async requestEmailChange(
    userId: string,
    dto: EmailChangeDto,
    meta: SessionMeta,
  ): Promise<{ ok: true; pendingEmail: string; devToken?: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw unauthorized();

    const password = requireRawString(dto.password, 'password', { min: 1, max: 128 });
    const check = await verifyPassword(password, user.passwordHash, user.passwordSalt);
    if (!check.ok) {
      throw new ApiError(401, 'invalid_credentials', 'The password is incorrect.');
    }

    const email = normalizeEmail(dto.email);
    if (email === user.email) {
      throw new ApiError(400, 'same_email', 'That is already your address.');
    }
    const taken = await this.prisma.user.findUnique({ where: { email } });
    if (taken) {
      throw new ApiError(409, 'email_taken', 'An account with that email already exists.');
    }

    const locale = await this.preferredLocale(userId);
    const { token } = await issueAuthToken(this.prisma, {
      userId,
      type: 'email_change',
      ipHash: meta.ipHash,
      context: JSON.stringify({ email }),
    });
    const url = `${this.appUrl()}/confirm-email?token=${encodeURIComponent(token)}`;

    try {
      await this.mail.send({
        to: email,
        ...emailChangeEmail({ locale, displayName: user.displayName, url, newEmail: email }),
      });
    } catch (error) {
      this.logger.error(`Email change link failed for ${userId}: ${describe(error)}`);
    }

    // Tell the old address, so a person who did not ask can react.
    this.mail
      .send({
        to: user.email,
        ...emailChangedNoticeEmail({ locale, displayName: user.displayName, newEmail: email }),
      })
      .catch(error =>
        this.logger.error(`Email change notice failed for ${userId}: ${describe(error)}`),
      );

    return {
      ok: true,
      pendingEmail: email,
      ...(this.exposeDevToken() ? { devToken: token } : {}),
    };
  }

  /**
   * Confirm the link sent to the new address. The address becomes primary and
   * verified, and every session closes: the account identity just changed.
   */
  async confirmEmailChange(token: string): Promise<{ ok: true; email: string }> {
    const consumed = await consumeAuthToken(this.prisma, { token, type: 'email_change' });
    if (!consumed) throw invalidToken('That confirmation link is invalid or has expired.');

    let email: string;
    try {
      const parsed = JSON.parse(consumed.context ?? '{}') as { email?: unknown };
      email = normalizeEmail(parsed.email);
    } catch {
      throw invalidToken('That confirmation link is invalid or has expired.');
    }

    const owner = await this.prisma.user.findUnique({ where: { id: consumed.userId } });
    if (!owner) throw invalidToken('That confirmation link is invalid or has expired.');

    const taken = await this.prisma.user.findUnique({ where: { email } });
    if (taken && taken.id !== consumed.userId) {
      throw new ApiError(409, 'email_taken', 'An account with that email already exists.');
    }
    const emailRow = await this.prisma.userEmail.findUnique({ where: { email } });
    if (emailRow && emailRow.userId !== consumed.userId) {
      throw new ApiError(409, 'email_taken', 'An account with that email already exists.');
    }

    const at = new Date();
    await this.prisma.$transaction(async tx => {
      await tx.user.update({
        where: { id: consumed.userId },
        data: { email, emailVerifiedAt: at, updatedAt: at },
      });
      await tx.userEmail.updateMany({
        where: { userId: consumed.userId },
        data: { isPrimary: false, updatedAt: at },
      });
      await tx.userEmail.upsert({
        where: { email },
        update: { userId: consumed.userId, isPrimary: true, verifiedAt: at, updatedAt: at },
        create: {
          id: crypto.randomUUID(),
          userId: consumed.userId,
          email,
          isPrimary: true,
          verifiedAt: at,
          createdAt: at,
          updatedAt: at,
        },
      });
      await tx.session.deleteMany({ where: { userId: consumed.userId } });
    });

    return { ok: true, email };
  }

  async issueSession(userId: string, meta: SessionMeta): Promise<IssuedSession> {
    const token = crypto.randomBytes(32).toString('base64url');
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + SESSION_TTL_MS);
    const absoluteExpiresAt = new Date(createdAt.getTime() + SESSION_ABSOLUTE_TTL_MS);
    // The idle window never outlives the absolute cap.
    const effectiveIdle = expiresAt < absoluteExpiresAt ? expiresAt : absoluteExpiresAt;
    await this.prisma.session.create({
      data: {
        tokenHash: hashToken(token),
        userId,
        createdAt,
        expiresAt: effectiveIdle,
        absoluteExpiresAt,
        lastUsedAt: createdAt,
        userAgent: meta.userAgent,
        ipHash: meta.ipHash,
      },
    });
    return { token, expiresAt: effectiveIdle, absoluteExpiresAt };
  }

  /** The owner sees device metadata, never the session token or its hash. */
  async listSessions(userId: string, currentTokenHash: string) {
    const now = new Date();
    const sessions = await this.prisma.session.findMany({
      where: { userId, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
    });
    return {
      sessions: sessions.map(session => ({
        id: session.id,
        current: session.tokenHash === currentTokenHash,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
        lastUsedAt: session.lastUsedAt ?? session.createdAt,
        expiresAt: session.expiresAt,
        absoluteExpiresAt: session.absoluteExpiresAt,
      })),
    };
  }

  async revokeSession(userId: string, sessionId: string): Promise<{ ok: true }> {
    const id = requireString(sessionId, 'id', { min: 1, max: 100 });
    const session = await this.prisma.session.findUnique({ where: { id } });
    if (!session || session.userId !== userId) {
      throw new ApiError(404, 'session_not_found', 'That session does not exist.');
    }
    await this.prisma.session.delete({ where: { id } });
    return { ok: true };
  }

  async revokeOtherSessions(
    userId: string,
    currentTokenHash: string,
  ): Promise<{ ok: true; revoked: number }> {
    const result = await this.prisma.session.deleteMany({
      where: { userId, tokenHash: { not: currentTokenHash } },
    });
    return { ok: true, revoked: result.count };
  }

  /** Resolve the session cookie into an auth context, or return null. */
  async authenticate(req: Request): Promise<{ userId: string; tokenHash: string } | null> {
    const token = parseSessionToken(req);
    if (!token) return null;
    const tokenHash = hashToken(token);
    const session = await this.prisma.session.findUnique({ where: { tokenHash } });
    if (!session) return null;

    const nowMs = Date.now();
    if (
      new Date(session.expiresAt).getTime() <= nowMs ||
      new Date(session.absoluteExpiresAt).getTime() <= nowMs
    ) {
      await this.prisma.session.deleteMany({ where: { tokenHash } });
      return null;
    }

    const user = await this.prisma.user.findUnique({ where: { id: session.userId } });
    if (!user || user.disabledAt || BLOCKED_STATUSES.has(user.status)) {
      // Suspension ends every open session, not only the next sign-in.
      await this.prisma.session.deleteMany({ where: { userId: session.userId } });
      return null;
    }

    // Keep `last_used_at` useful for the device list without a write per
    // request: at most one update every five minutes per session. The same
    // write slides the idle expiry, never past the absolute cap.
    if (!session.lastUsedAt || nowMs - session.lastUsedAt.getTime() > SESSION_TOUCH_INTERVAL_MS) {
      const slid = new Date(nowMs + SESSION_TTL_MS);
      const cap = new Date(session.absoluteExpiresAt);
      await this.prisma.session.updateMany({
        where: { tokenHash },
        data: {
          lastUsedAt: new Date(nowMs),
          expiresAt: slid < cap ? slid : cap,
        },
      });
    }
    return { userId: user.id, tokenHash };
  }

  setSessionCookie(res: ExpressResponse, token: string, expiresAt: Date): void {
    res.append('Set-Cookie', this.serialise(token, `Expires=${expiresAt.toUTCString()}`));
  }

  clearSessionCookie(res: ExpressResponse): void {
    res.append('Set-Cookie', this.serialise('', 'Max-Age=0'));
  }

  private serialise(token: string, extra: string): string {
    const parts = [
      `${SESSION_COOKIE}=${token ? encodeURIComponent(token) : ''}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      extra,
    ];
    if (this.secureCookie) parts.push('Secure');
    return parts.join('; ');
  }

  private async sendVerification(
    userId: string,
    email: string,
    displayName: string,
    locale: string,
  ): Promise<string | null> {
    const { token } = await issueAuthToken(this.prisma, {
      userId,
      type: 'email_verification',
      ipHash: null,
    });
    const url = `${this.appUrl()}/verify-email?token=${encodeURIComponent(token)}`;
    try {
      await this.mail.send({
        to: email,
        ...verificationEmail({ locale, displayName, url }),
      });
    } catch (error) {
      // The account exists; the resend endpoint retries once mail is fixed.
      this.logger.error(`Verification email failed for ${userId}: ${describe(error)}`);
    }
    return this.exposeDevToken() ? token : null;
  }

  private async notifyPasswordChanged(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return;
    const locale = await this.preferredLocale(userId);
    await this.mail.send({
      to: user.email,
      ...passwordChangedEmail({ locale, displayName: user.displayName }),
    });
  }

  private async preferredLocale(userId: string): Promise<string> {
    const preferences = await this.prisma.userPreferences.findUnique({ where: { userId } });
    return preferences?.locale ?? 'en';
  }

  private appUrl(): string {
    return (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
  }

  /**
   * Test/development escape hatch for the console mail driver. It is ignored
   * in production, so a real deployment never returns a token in a response.
   */
  private exposeDevToken(): boolean {
    return (
      process.env.MAIL_EXPOSE_DEV_TOKENS === 'true' && process.env.NODE_ENV !== 'production'
    );
  }
}

function invalidCredentials(): ApiError {
  return new ApiError(401, 'invalid_credentials', 'Email or password is incorrect.');
}

function invalidToken(message: string): ApiError {
  return new ApiError(400, 'invalid_token', message);
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseSessionToken(req: Request): string | null {
  const cookie = req.headers.cookie;
  if (!cookie) return null;
  for (const part of cookie.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() !== SESSION_COOKIE) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return part.slice(index + 1).trim();
    }
  }
  return null;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}
