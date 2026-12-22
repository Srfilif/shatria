import crypto from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { hashToken } from './passwords';

export const AUTH_TOKEN_TYPES = [
  'email_verification',
  'password_reset',
  'email_change',
  'mfa_challenge',
] as const;
export type AuthTokenType = (typeof AUTH_TOKEN_TYPES)[number];

/** Verification links are valid for a day; reset links for one hour. */
const TTL_MS: Record<AuthTokenType, number> = {
  email_verification: 24 * 60 * 60 * 1000,
  password_reset: 60 * 60 * 1000,
  email_change: 24 * 60 * 60 * 1000,
  mfa_challenge: 5 * 60 * 1000,
};

/**
 * Create a single-use token. Only the SHA-256 hash reaches the database;
 * the raw value is returned once so the caller can put it in an email link.
 * Older unused tokens of the same type stop working, so only the newest link
 * in the inbox is valid.
 */
export async function issueAuthToken(
  prisma: PrismaClient,
  input: {
    userId: string;
    type: AuthTokenType;
    ipHash?: string | null;
    /** Small JSON payload, e.g. the pending address of an email change. */
    context?: string | null;
    now?: Date;
  },
): Promise<{ token: string; expiresAt: Date }> {
  const now = input.now ?? new Date();
  const expiresAt = new Date(now.getTime() + TTL_MS[input.type]);
  const token = crypto.randomBytes(32).toString('base64url');

  await prisma.$transaction([
    prisma.authToken.updateMany({
      where: { userId: input.userId, type: input.type, consumedAt: null },
      data: { consumedAt: now },
    }),
    prisma.authToken.create({
      data: {
        id: crypto.randomUUID(),
        userId: input.userId,
        type: input.type,
        tokenHash: hashToken(token),
        expiresAt,
        createdAt: now,
        ipHash: input.ipHash ?? null,
        context: input.context ?? null,
      },
    }),
  ]);

  return { token, expiresAt };
}

/**
 * Consume a token atomically. Two concurrent requests cannot both succeed:
 * the conditional update only matches the first one.
 */
export async function consumeAuthToken(
  prisma: PrismaClient,
  input: { token: string; type: AuthTokenType; now?: Date },
): Promise<{ userId: string; context: string | null } | null> {
  if (typeof input.token !== 'string' || input.token.length < 20) return null;
  const now = input.now ?? new Date();
  const tokenHash = hashToken(input.token);

  const token = await prisma.authToken.findUnique({ where: { tokenHash } });
  if (!token || token.type !== input.type) return null;
  if (token.consumedAt || token.expiresAt.getTime() <= now.getTime()) return null;

  const consumed = await prisma.authToken.updateMany({
    where: {
      tokenHash,
      type: input.type,
      consumedAt: null,
      expiresAt: { gt: now },
    },
    data: { consumedAt: now },
  });

  return consumed.count === 1 ? { userId: token.userId, context: token.context } : null;
}
