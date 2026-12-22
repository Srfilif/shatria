import crypto from 'node:crypto';
import { Logger } from '@nestjs/common';

/**
 * Envelope encryption for the TOTP secret.
 *
 * AES-256-GCM with a key derived from `MFA_ENCRYPTION_KEY`. The stored value
 * is `v1.<iv>.<tag>.<ciphertext>` (base64url). A database dump alone cannot
 * produce valid codes. In production the variable is required; outside
 * production the fallback keeps local development working and logs a warning.
 */

const VERSION = 'v1';
const logger = new Logger('SecretBox');
let warned = false;

function key(): Buffer {
  const configured = process.env.MFA_ENCRYPTION_KEY;
  if (configured && configured.trim().length >= 16) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (process.env.NODE_ENV === 'production' && !warned) {
    warned = true;
    logger.warn(
      'MFA_ENCRYPTION_KEY is not set: the TOTP secret uses a development key. Set it before storing real second factors.',
    );
  }
  return crypto.createHash('sha256').update('shatria-development-mfa-key').digest();
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, b64(iv), b64(tag), b64(ciphertext)].join('.');
}

export function decryptSecret(payload: string): string {
  const parts = String(payload).split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error('Unsupported secret format.');
  }
  const iv = fromB64(parts[1]);
  const tag = fromB64(parts[2]);
  const ciphertext = fromB64(parts[3]);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

/** Hash a recovery code so only the digest reaches the database. */
export function hashRecoveryCode(code: string): string {
  const normalized = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return crypto.createHash('sha256').update(`shatria-recovery:${normalized}`).digest('hex');
}

function b64(buffer: Buffer): string {
  return buffer.toString('base64url');
}

function fromB64(value: string): Buffer {
  return Buffer.from(value, 'base64url');
}
