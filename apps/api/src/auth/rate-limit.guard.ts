import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../common/api-error';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 40;

/**
 * Small in-memory limiter for the two credential endpoints. It is intentionally
 * process-local: one API process, no extra store to operate.
 */
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const key = request.ip || request.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = this.hits.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + WINDOW_MS };
      this.hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > MAX_ATTEMPTS) {
      throw new ApiError(429, 'rate_limited', 'Too many attempts. Try again in a few minutes.');
    }
    return true;
  }
}
