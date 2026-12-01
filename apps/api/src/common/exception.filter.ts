import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

interface ErrorBody {
  code?: unknown;
  message?: unknown;
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'server_error';
    let message = 'Unexpected server error.';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const parsed = body as ErrorBody;
        if (typeof parsed.code === 'string') code = parsed.code;
        else if (status === HttpStatus.BAD_REQUEST) code = 'invalid_request';
        else code = 'error';

        if (Array.isArray(parsed.message)) {
          message = typeof parsed.message[0] === 'string' ? parsed.message[0] : message;
        } else if (typeof parsed.message === 'string') {
          message = parsed.message;
        }
      }
      if (status >= 500) this.logger.error(message, exception.stack);
    } else {
      this.logger.error(
        'Unhandled exception',
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    if (response.headersSent) return;
    response.status(status).json({ error: { code, message } });
  }
}
