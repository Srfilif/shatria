import { Injectable } from '@nestjs/common';
import { accountPayload } from '../common/payload';
import { ApiError } from '../common/api-error';
import {
  normalizeEmail,
  optionalString,
  requireString,
} from '../common/validation';
import { DEFAULT_LOADOUT, FREE_ITEMS, STARTER_COINS } from '../domain/catalogue';
import { computeReputation } from '../domain/economy';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto } from './dto';
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  hashPassword,
  hashToken,
  verifyPassword,
} from './passwords';
import crypto from 'node:crypto';
import type { Request, Response as ExpressResponse } from 'express';

export interface IssuedSession {
  token: string;
  expiresAt: Date;
}

@Injectable()
export class AuthService {
  private readonly secureCookie = process.env.COOKIE_SECURE === 'true';

  constructor(private readonly prisma: PrismaService) {}

  async register(dto: RegisterDto) {
    const email = normalizeEmail(dto.email);
    const password = requireString(dto.password, 'password', { min: 8, max: 128 });
    const requestedName = optionalString(dto.displayName, 24);
    const displayName = requestedName || email.split('@')[0].slice(0, 24);
    if (displayName.length < 2) {
      throw new ApiError(400, 'invalid_display_name', 'Display name must be at least 2 characters.');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ApiError(409, 'email_taken', 'An account with that email already exists.');
    }

    const { hash, salt } = hashPassword(password);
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
            passwordSalt: salt,
            displayName,
            avatar: '♟',
            role: 'learner',
            createdAt: at,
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

    const session = await this.issueSession(userId);
    return { session, payload: await accountPayload(this.prisma, userId) };
  }

  async login(dto: LoginDto) {
    const email = normalizeEmail(dto.email);
    const password = requireString(dto.password, 'password', { min: 1, max: 128 });

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      throw new ApiError(401, 'invalid_credentials', 'Email or password is incorrect.');
    }

    const session = await this.issueSession(user.id);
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

  async issueSession(userId: string): Promise<IssuedSession> {
    const token = crypto.randomBytes(32).toString('base64url');
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + SESSION_TTL_MS);
    await this.prisma.session.create({
      data: {
        tokenHash: hashToken(token),
        userId,
        createdAt,
        expiresAt,
      },
    });
    return { token, expiresAt };
  }

  /** Resolve the session cookie into an auth context, or return null. */
  async authenticate(req: Request): Promise<{ userId: string; tokenHash: string } | null> {
    const token = parseSessionToken(req);
    if (!token) return null;
    const tokenHash = hashToken(token);
    const session = await this.prisma.session.findUnique({ where: { tokenHash } });
    if (!session) return null;

    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      await this.prisma.session.deleteMany({ where: { tokenHash } });
      return null;
    }

    const user = await this.prisma.user.findUnique({ where: { id: session.userId } });
    if (!user) return null;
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

