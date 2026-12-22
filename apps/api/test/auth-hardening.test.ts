/**
 * auth-hardening.test.ts — Phase 2 over real HTTP: Argon2id, email
 * verification, password reset, password change and token single use.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaClient } from '@prisma/client';
import { createApiApplication } from '../src/bootstrap';
import { createTestDatabase, removeTestDatabase, type TestDatabase } from './helpers';

let app: NestExpressApplication;
let base = '';
let db: TestDatabase;
let prisma: PrismaClient;

process.env.MAIL_DRIVER = 'log';
process.env.MAIL_EXPOSE_DEV_TOKENS = 'true';

before(async () => {
  db = await createTestDatabase('test_auth2');
  process.env.DATABASE_URL = db.url;
  app = await createApiApplication({ staticDir: null, logger: false });
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address() as AddressInfo;
  base = `http://127.0.0.1:${address.port}`;
  prisma = new PrismaClient({ datasourceUrl: db.url });
});

after(async () => {
  await prisma?.$disconnect();
  await app.close();
  await removeTestDatabase(db);
});

async function post(path: string, body: unknown, cookie = '') {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    data: text ? JSON.parse(text) : null,
    cookie: (response.headers.getSetCookie?.() ?? [])
      .find(value => value.startsWith('chess_session='))
      ?.split(';')[0] ?? '',
    setCookie: response.headers.getSetCookie?.() ?? [],
  };
}

async function me(cookie: string) {
  const response = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } });
  return response.status;
}

async function signUp(email: string, password = 'correct-horse-battery') {
  const registered = await post('/api/auth/register', {
    email,
    password,
    displayName: 'Tester',
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.data.verificationRequired, true);
  return registered.data.devToken as string;
}

async function verify(token: string) {
  return post('/api/auth/verify-email', { token });
}

async function signIn(email: string, password: string) {
  return post('/api/auth/login', { email, password });
}

test('phase 2: verification, Argon2id and password flows', async t => {
  await t.test('registration stores an Argon2id hash and keeps the account pending', async () => {
    const registered = await post('/api/auth/register', {
      email: 'argon@example.com',
      password: 'correct-horse-battery',
      displayName: 'Argon',
    });
    assert.equal(registered.status, 201);
    assert.equal(registered.data.verificationRequired, true);
    assert.equal(registered.cookie, '', 'no session before verification');

    const user = await prisma.user.findUnique({ where: { email: 'argon@example.com' } });
    assert.ok(user?.passwordHash.startsWith('$argon2id$'), 'the stored hash is Argon2id');
    assert.equal(user?.passwordSalt, '');
    assert.equal(user?.status, 'pending_verification');
    assert.equal(user?.emailVerifiedAt, null);

    const blocked = await signIn('argon@example.com', 'correct-horse-battery');
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.error.code, 'email_not_verified');

    const emailRow = await prisma.userEmail.findUnique({ where: { email: 'argon@example.com' } });
    assert.equal(emailRow?.verifiedAt, null);
  });

  await t.test('a verification link works once and activates the account', async () => {
    const token = await signUp('once@example.com');
    const first = await verify(token);
    assert.equal(first.status, 200);
    assert.equal(first.data.ok, true);

    const user = await prisma.user.findUnique({ where: { email: 'once@example.com' } });
    assert.equal(user?.status, 'active');
    assert.ok(user?.emailVerifiedAt instanceof Date);
    const emailRow = await prisma.userEmail.findUnique({ where: { email: 'once@example.com' } });
    assert.ok(emailRow?.verifiedAt instanceof Date);

    const reuse = await verify(token);
    assert.equal(reuse.status, 400);
    assert.equal(reuse.data.error.code, 'invalid_token');

    const login = await signIn('once@example.com', 'correct-horse-battery');
    assert.equal(login.status, 200);
    assert.ok(login.cookie.startsWith('chess_session='));
  });

  await t.test('resending invalidates the previous link and answers generically', async () => {
    const oldToken = await signUp('resend@example.com');

    const unknown = await post('/api/auth/resend-verification', { email: 'nobody@example.com' });
    assert.equal(unknown.status, 200);
    assert.equal(unknown.data.devToken, undefined, 'unknown addresses reveal nothing');

    const resent = await post('/api/auth/resend-verification', { email: 'resend@example.com' });
    assert.equal(resent.status, 200);
    assert.ok(resent.data.devToken);
    assert.notEqual(resent.data.devToken, oldToken);

    assert.equal((await verify(oldToken)).status, 400, 'the old link is dead');
    assert.equal((await verify(resent.data.devToken)).status, 200);
  });

  await t.test('an expired verification token is rejected', async () => {
    const raw = 'expired-verification-token-value-123456';
    const user = await prisma.user.findUnique({ where: { email: 'once@example.com' } });
    assert.ok(user);
    await prisma.authToken.create({
      data: {
        id: crypto.randomUUID(),
        userId: user.id,
        type: 'email_verification',
        tokenHash: crypto.createHash('sha256').update(raw).digest('hex'),
        expiresAt: new Date(Date.now() - 60_000),
        createdAt: new Date(Date.now() - 120_000),
      },
    });
    const response = await verify(raw);
    assert.equal(response.status, 400);
    assert.equal(response.data.error.code, 'invalid_token');
  });

  await t.test('a legacy scrypt hash still logs in and is rehashed to Argon2id', async () => {
    const now = new Date();
    const salt = 'legacy-salt';
    const legacyHash = crypto.scryptSync('legacy-pass-1234', salt, 64).toString('hex');
    await prisma.user.create({
      data: {
        id: 'legacy-scrypt',
        email: 'legacy@example.com',
        passwordHash: legacyHash,
        passwordSalt: salt,
        displayName: 'Legacy',
        status: 'active',
        emailVerifiedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    });
    await prisma.account.create({ data: { userId: 'legacy-scrypt', updatedAt: now } });

    const login = await signIn('legacy@example.com', 'legacy-pass-1234');
    assert.equal(login.status, 200);

    const rehashed = await prisma.user.findUnique({ where: { id: 'legacy-scrypt' } });
    assert.ok(rehashed?.passwordHash.startsWith('$argon2id$'));
    assert.equal(rehashed?.passwordSalt, '');

    // The same password still works against the new hash.
    assert.equal((await signIn('legacy@example.com', 'legacy-pass-1234')).status, 200);
  });

  await t.test('forgot-password answers the same for known and unknown addresses', async () => {
    const unknown = await post('/api/auth/forgot-password', { email: 'ghost@example.com' });
    assert.equal(unknown.status, 200);
    assert.equal(unknown.data.devToken, undefined);

    const known = await post('/api/auth/forgot-password', { email: 'once@example.com' });
    assert.equal(known.status, 200);
    assert.ok(known.data.devToken);
  });

  await t.test('reset changes the password once, closes sessions and rejects reuse', async () => {
    const token = await signUp('reset@example.com');
    await verify(token);
    const session = await signIn('reset@example.com', 'correct-horse-battery');
    assert.equal(session.status, 200);
    assert.equal(await me(session.cookie), 200);

    const requested = await post('/api/auth/forgot-password', { email: 'reset@example.com' });
    assert.ok(requested.data.devToken);

    const reset = await post('/api/auth/reset-password', {
      token: requested.data.devToken,
      password: 'new-secret-pass-42',
    });
    assert.equal(reset.status, 200);

    assert.equal(await me(session.cookie), 401, 'reset closes open sessions');
    assert.equal((await signIn('reset@example.com', 'correct-horse-battery')).status, 401);
    assert.equal((await signIn('reset@example.com', 'new-secret-pass-42')).status, 200);

    const reuse = await post('/api/auth/reset-password', {
      token: requested.data.devToken,
      password: 'another-secret-99',
    });
    assert.equal(reuse.status, 400);
    assert.equal(reuse.data.error.code, 'invalid_token');
  });

  await t.test('an expired reset token is rejected', async () => {
    const user = await prisma.user.findUnique({ where: { email: 'reset@example.com' } });
    assert.ok(user);
    const raw = 'expired-reset-token-value-1234567890';
    await prisma.authToken.create({
      data: {
        id: crypto.randomUUID(),
        userId: user.id,
        type: 'password_reset',
        tokenHash: crypto.createHash('sha256').update(raw).digest('hex'),
        expiresAt: new Date(Date.now() - 1000),
        createdAt: new Date(Date.now() - 2000),
      },
    });
    const response = await post('/api/auth/reset-password', {
      token: raw,
      password: 'whatever-pass-123',
    });
    assert.equal(response.status, 400);
  });

  await t.test('change-password needs the current password and revokes other sessions', async () => {
    const token = await signUp('change@example.com');
    await verify(token);

    const first = await signIn('change@example.com', 'correct-horse-battery');
    const second = await signIn('change@example.com', 'correct-horse-battery');
    assert.ok(first.cookie && second.cookie);

    const wrong = await post(
      '/api/auth/change-password',
      { currentPassword: 'not-my-password', newPassword: 'changed-pass-123' },
      first.cookie,
    );
    assert.equal(wrong.status, 401);
    assert.equal(wrong.data.error.code, 'invalid_credentials');

    const same = await post(
      '/api/auth/change-password',
      { currentPassword: 'correct-horse-battery', newPassword: 'correct-horse-battery' },
      first.cookie,
    );
    assert.equal(same.status, 400);
    assert.equal(same.data.error.code, 'same_password');

    const changed = await post(
      '/api/auth/change-password',
      { currentPassword: 'correct-horse-battery', newPassword: 'changed-pass-123' },
      first.cookie,
    );
    assert.equal(changed.status, 200);

    assert.equal(await me(first.cookie), 200, 'the caller keeps its session');
    assert.equal(await me(second.cookie), 401, 'other sessions are closed');
    assert.equal((await signIn('change@example.com', 'correct-horse-battery')).status, 401);
    assert.equal((await signIn('change@example.com', 'changed-pass-123')).status, 200);
  });

  await t.test('weak and common passwords are rejected', async () => {
    const common = await post('/api/auth/register', {
      email: 'weak@example.com',
      password: 'password123',
    });
    assert.equal(common.status, 400);
    assert.equal(common.data.error.code, 'weak_password');

    const emailLike = await post('/api/auth/register', {
      email: 'weak2@example.com',
      password: 'weak2@example.com',
    });
    assert.equal(emailLike.status, 400);
    assert.equal(emailLike.data.error.code, 'weak_password');

    const short = await post('/api/auth/register', {
      email: 'weak3@example.com',
      password: 'short',
    });
    assert.equal(short.status, 400);
  });

  await t.test('login accepts the handle as identifier', async () => {
    const token = await signUp('handle@example.com');
    await verify(token);
    const login = await signIn('handle@example.com', 'correct-horse-battery');
    assert.ok(login.cookie);

    const patch = await fetch(`${base}/api/account/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: login.cookie },
      body: JSON.stringify({ handle: 'handle_player' }),
    });
    assert.equal(patch.status, 200);

    const byHandle = await post('/api/auth/login', {
      identifier: 'handle_player',
      password: 'correct-horse-battery',
    });
    assert.equal(byHandle.status, 200);
    assert.ok(byHandle.cookie);
  });
});
