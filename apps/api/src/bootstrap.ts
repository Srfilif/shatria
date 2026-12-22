import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import express, { json } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/exception.filter';
import { resolvePrismaOptions } from './prisma/database-connection';

interface CreateOptions {
  staticDir?: string | null;
  logger?: boolean;
}

/**
 * Build the HTTP application. In production it also serves the built Vite
 * client, so `pnpm build && pnpm start` is one origin: no CORS and no
 * cross-site cookie problems. Tests pass `staticDir: null`.
 */
export async function createApiApplication(
  options: CreateOptions = {},
): Promise<NestExpressApplication> {
  // Connect details must be known before Nest instantiates PrismaService.
  await resolvePrismaOptions();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger: options.logger === false ? false : ['error', 'warn', 'log'],
  });

  app.disable('x-powered-by');
  // Behind a reverse proxy (Fly, Railway, nginx...) set TRUST_PROXY=1 so request.ip is the real client.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
  app.use(securityHeaders);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new ApiExceptionFilter());
  app.use(json({ limit: '512kb' }));

  const staticDir =
    options.staticDir === undefined ? defaultStaticDir() : options.staticDir;
  if (staticDir) registerStatic(app, staticDir);

  await app.init();
  registerBodyParserErrors(app);

  return app;
}

/**
 * Baseline security headers. The CSP allows only same-origin scripts (the
 * client has no inline scripts), Google Fonts for typography, and inline
 * styles (React sets style attributes). HSTS is sent only when the deployment
 * says it is on HTTPS (COOKIE_SECURE=true), so local HTTP development works.
 */
export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Account payloads, sessions and rooms are per-user: no shared cache may keep them.
  if (req.path.startsWith('/api')) res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
  );
  if (process.env.COOKIE_SECURE === 'true') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

function defaultStaticDir(): string | null {
  const dir = path.resolve(__dirname, '..', '..', 'web', 'dist');
  return fs.existsSync(path.join(dir, 'index.html')) ? dir : null;
}

/**
 * Serve the Vite build with an SPA fallback. API routes are matched first, so
 * `/api/*` can never fall through to index.html.
 */
function registerStatic(app: NestExpressApplication, staticDir: string): void {
  const indexFile = path.join(staticDir, 'index.html');
  if (!fs.existsSync(indexFile)) {
    console.warn(`[api] web build not found at ${staticDir}; run "pnpm build" to serve the client.`);
    return;
  }

  const instance = app.getHttpAdapter().getInstance();
  instance.use(express.static(staticDir, { index: false, maxAge: '1h' }));
  instance.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexFile);
  });
}

/** Keep body-parser failures in the same `{ error: { code, message } }` envelope. */
function registerBodyParserErrors(app: NestExpressApplication): void {
  const instance = app.getHttpAdapter().getInstance();
  instance.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    const parseError =
      err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large';
    const status =
      parseError
        ? 400
        : Number.isInteger(err?.status) && err.status >= 400 && err.status < 600
          ? err.status
          : 500;
    if (status >= 500) console.error('[api]', err);
    res.status(status).json({
      error: {
        code: err?.code || (parseError ? 'invalid_json' : 'server_error'),
        message: status >= 500 ? 'Unexpected server error.' : err.message,
      },
    });
  });
}
