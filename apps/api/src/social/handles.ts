import { ApiError } from '../common/api-error';

const HANDLE_PATTERN = /^[a-z0-9_]{3,20}$/;
const RESERVED = new Set([
  'admin', 'administrator', 'root', 'shatria', 'support', 'help', 'api', 'www', 'me', 'u', 'play',
  'settings', 'system', 'staff', 'moderator', 'mod', 'null', 'undefined', 'bot', 'official',
]);

/** Normalise and validate a public handle. Returns the lowercase handle. */
export function parseHandle(input: string): string {
  const handle = input.trim().toLowerCase().replace(/^@/, '');
  if (!HANDLE_PATTERN.test(handle)) {
    throw new ApiError(400, 'invalid_handle', 'Handle must be 3–20 letters, numbers or underscores.');
  }
  if (RESERVED.has(handle)) {
    throw new ApiError(400, 'reserved_handle', 'That handle is reserved.');
  }
  return handle;
}
