import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * HTTP exception with a stable machine-readable code. The exception filter
 * turns it into `{ error: { code, message } }`, the shape the web client reads.
 */
export class ApiError extends HttpException {
  constructor(status: number, code: string, message: string) {
    super({ code, message }, status);
  }
}

export function unauthorized(message = 'Sign in required.'): ApiError {
  return new ApiError(HttpStatus.UNAUTHORIZED, 'unauthorized', message);
}
