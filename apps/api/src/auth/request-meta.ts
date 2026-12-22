import crypto from 'node:crypto';
import type { Request } from 'express';

/**
 * Device metadata stored with a session. The address is never stored raw:
 * `IP_HASH_SALT` + address go through SHA-256, and the retention task removes
 * old sessions. The user agent is trimmed; it is informational only.
 */
export interface SessionMeta {
  userAgent: string | null;
  ipHash: string | null;
}

export function sessionMeta(req: Request): SessionMeta {
  return {
    userAgent: cleanUserAgent(req.headers['user-agent']),
    ipHash: hashIp(req.ip || req.socket?.remoteAddress || ''),
  };
}

export function hashIp(address: string): string | null {
  const value = String(address || '').trim();
  if (!value) return null;
  const salt = process.env.IP_HASH_SALT || 'shatria-ip';
  return crypto.createHash('sha256').update(`${salt}:${value}`).digest('hex');
}

function cleanUserAgent(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.replace(/[\r\n\t]/g, ' ').trim().slice(0, 200);
  return clean || null;
}
