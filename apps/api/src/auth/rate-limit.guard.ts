import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../common/api-error';

const WINDOW_MS = 15 * 60 * 1000;
/** One address may try many accounts (shared NAT), so it gets the wider budget. */
const MAX_PER_ADDRESS = 60;
/** One address hammering the same account is the shape of a password attack. */
const MAX_PER_ACCOUNT = 10;
const MAX_ENTRIES = 10_000;

/**
 * Small in-memory limiter for the two credential endpoints. It is intentionally
 * process-local: one API process, no extra store to operate.
 */
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const address = request.ip || request.socket?.remoteAddress || 'unknown';
    const identifier = readIdentifier(request.body);
    const now = Date.now();

    this.hit(`ip:${address}`, MAX_PER_ADDRESS, now);
    if (identifier) this.hit(`account:${address}:${identifier}`, MAX_PER_ACCOUNT, now);
    return true;
  }

  private hit(key: string, limit: number, now: number): void {
    this.prune(now);
    let entry = this.hits.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + WINDOW_MS };
      this.hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > limit) {
      throw new ApiError(429, 'rate_limited', 'Too many attempts. Try again in a few minutes.');
    }
  }

  /** Drop expired counters so a stream of new addresses cannot grow the map. */
  private prune(now: number): void {
    if (this.hits.size < MAX_ENTRIES) return;
    for (const [key, entry] of this.hits) {
      if (now > entry.resetAt) this.hits.delete(key);
    }
  }
}

function readIdentifier(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const source = body as { email?: unknown; identifier?: unknown };
  const value = source.email ?? source.identifier;
  return typeof value === 'string' ? value.trim().toLowerCase().slice(0, 200) : null;
}
