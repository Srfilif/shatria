import { HttpStatus } from '@nestjs/common';
import { ApiError } from './api-error';

export function requireString(
  value: unknown,
  field: string,
  { min = 1, max = 500, pattern = null }: { min?: number; max?: number; pattern?: RegExp | null } = {},
): string {
  if (typeof value !== 'string') {
    throw new ApiError(HttpStatus.BAD_REQUEST, 'invalid_request', `${field} is required.`);
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      'invalid_request',
      `${field} must be at least ${min} characters.`,
    );
  }
  if (trimmed.length > max) {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      'invalid_request',
      `${field} must be at most ${max} characters.`,
    );
  }
  if (pattern && !pattern.test(trimmed)) {
    throw new ApiError(HttpStatus.BAD_REQUEST, 'invalid_request', `${field} has an invalid format.`);
  }
  return trimmed;
}

/**
 * Required string that keeps its exact bytes. Used for passwords: trimming
 * would silently change what the player typed (NIST SP 800-63B).
 */
export function requireRawString(
  value: unknown,
  field: string,
  { min = 1, max = 500 }: { min?: number; max?: number } = {},
): string {
  if (typeof value !== 'string') {
    throw new ApiError(HttpStatus.BAD_REQUEST, 'invalid_request', `${field} is required.`);
  }
  const length = Array.from(value).length;
  if (length < min) {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      'invalid_request',
      `${field} must be at least ${min} characters.`,
    );
  }
  if (length > max) {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      'invalid_request',
      `${field} must be at most ${max} characters.`,
    );
  }
  return value;
}

export function optionalString(value: unknown, max = 500): string | null {
  if (value == null) return null;
  if (typeof value !== 'string') {
    throw new ApiError(HttpStatus.BAD_REQUEST, 'invalid_request', 'Expected a string.');
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      'invalid_request',
      `Value must be at most ${max} characters.`,
    );
  }
  return trimmed || null;
}

export function requireNumber(
  value: unknown,
  field: string,
  { min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY, integer = false } = {},
): number {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number)) {
    throw new ApiError(HttpStatus.BAD_REQUEST, 'invalid_request', `${field} must be a number.`);
  }
  if (integer && !Number.isInteger(number)) {
    throw new ApiError(HttpStatus.BAD_REQUEST, 'invalid_request', `${field} must be an integer.`);
  }
  if (number < min || number > max) {
    throw new ApiError(HttpStatus.BAD_REQUEST, 'invalid_request', `${field} is out of range.`);
  }
  return number;
}

export function requireEnum<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      'invalid_request',
      `${field} must be one of: ${allowed.join(', ')}.`,
    );
  }
  return value as T;
}

export function normalizeEmail(value: unknown): string {
  const email = requireString(value, 'email', { max: 200 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new ApiError(HttpStatus.BAD_REQUEST, 'invalid_email', 'Enter a valid email address.');
  }
  return email;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clampLimit(value: unknown, fallback: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(1, Math.min(50, Math.round(number)));
}
