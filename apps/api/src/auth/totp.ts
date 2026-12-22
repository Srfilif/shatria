import crypto from 'node:crypto';

/**
 * Minimal TOTP (RFC 6238) implementation for the second factor.
 *
 * SHA-1, 6 digits, 30-second steps: the combination every authenticator app
 * supports. The secret is 20 random bytes encoded as base32 (RFC 4648).
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;
/** Accept the previous and the next step to absorb clock drift. */
export const TOTP_WINDOW = 1;

export function encodeBase32(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function decodeBase32(input: string): Buffer {
  const clean = String(input).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** 160-bit secret, the size RFC 4226 recommends for HMAC-SHA1. */
export function generateTotpSecret(): string {
  return encodeBase32(crypto.randomBytes(20));
}

export function currentStep(now = Date.now()): number {
  return Math.floor(now / 1000 / TOTP_STEP_SECONDS);
}

function hotp(secret: Buffer, counter: number): string {
  const message = Buffer.alloc(8);
  message.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  message.writeUInt32BE(counter >>> 0, 4);
  const digest = crypto.createHmac('sha1', secret).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

export function totpCode(secret: string, now = Date.now()): string {
  return hotp(decodeBase32(secret), currentStep(now));
}

export interface TotpCheck {
  /** The step that matched, so the caller can refuse a replay. */
  step: number;
}

/**
 * Check a code against the secret. Returns the matching step or null.
 * `lastStep` rejects a code that already opened a session (replay).
 */
export function verifyTotpCode(
  secret: string,
  input: unknown,
  options: { now?: number; window?: number; lastStep?: number | null } = {},
): TotpCheck | null {
  const code = normalizeTotpCode(input);
  if (!/^\d{6}$/.test(code)) return null;

  const secretBytes = decodeBase32(secret);
  if (secretBytes.length === 0) return null;

  const now = options.now ?? Date.now();
  const window = options.window ?? TOTP_WINDOW;
  const step = currentStep(now);

  for (let drift = -window; drift <= window; drift += 1) {
    const candidate = step + drift;
    if (candidate < 0) continue;
    if (options.lastStep != null && candidate <= options.lastStep) continue;
    if (constantTimeEqual(hotp(secretBytes, candidate), code)) return { step: candidate };
  }
  return null;
}

export function normalizeTotpCode(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\s-]/g, '');
}

export function otpauthUrl(input: {
  secret: string;
  account: string;
  issuer?: string;
}): string {
  const issuer = input.issuer || 'Shatria';
  const label = `${issuer}:${input.account}`;
  const params = new URLSearchParams({
    secret: input.secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${encodeURIComponent(label)}?${params.toString()}`;
}

function constantTimeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
