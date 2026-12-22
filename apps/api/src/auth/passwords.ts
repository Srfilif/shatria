import crypto from 'node:crypto';
import argon2 from 'argon2';

export const SESSION_COOKIE = 'chess_session';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function positiveNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Idle expiry: a session that is not used for this long is closed. It moves
 * forward with activity, up to the absolute cap below.
 */
export const SESSION_TTL_MS = positiveNumber(process.env.SESSION_IDLE_TTL_MS, 30 * DAY_MS);

/**
 * Hard cap from the moment the session was created. Activity never moves it,
 * so a stolen cookie cannot stay valid forever (NIST SP 800-63B-4).
 */
export const SESSION_ABSOLUTE_TTL_MS = positiveNumber(
  process.env.SESSION_ABSOLUTE_TTL_MS,
  90 * DAY_MS,
);

/** How often `last_used_at` is written for one session. */
export const SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Argon2id parameters (OWASP baseline): 19 MiB, 2 passes, one lane.
 * The encoded hash carries its own parameters, so a future change can detect
 * an old hash and rehash it on the next successful login.
 */
export const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export interface PasswordCheck {
  ok: boolean;
  /** True when the stored hash is a legacy scrypt hash: rehash after login. */
  needsRehash: boolean;
}

/**
 * Verify a password against an Argon2id encoded hash, or a hash made by the
 * previous scrypt scheme. The legacy salt column is empty for Argon2id.
 */
export async function verifyPassword(
  password: string,
  storedHash: string,
  legacySalt = '',
): Promise<PasswordCheck> {
  if (!storedHash) return { ok: false, needsRehash: false };

  if (storedHash.startsWith('$argon2')) {
    try {
      return { ok: await argon2.verify(storedHash, password), needsRehash: false };
    } catch {
      return { ok: false, needsRehash: false };
    }
  }

  return { ok: verifyLegacyScrypt(password, legacySalt, storedHash), needsRehash: true };
}

function verifyLegacyScrypt(password: string, salt: string, expectedHex: string): boolean {
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

let dummyHash: Promise<string> | null = null;

/**
 * A real Argon2id hash for a fixed placeholder. Unknown emails run one full
 * verification so a fast reply cannot reveal which addresses have accounts.
 */
export function dummyPasswordHash(): Promise<string> {
  dummyHash ??= hashPassword('shatria-timing-placeholder');
  return dummyHash;
}
