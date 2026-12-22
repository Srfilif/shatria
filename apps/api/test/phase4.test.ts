/**
 * phase4.test.ts — Phase 4 over real HTTP: verified email change, absolute
 * session expiry and role-based access control.
 */

import assert from 'node:assert/strict';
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
process.env.MFA_ENCRYPTION_KEY = 'phase-4-test-encryption-key';
process.env.IP_HASH_SALT = 'phase-4-test-ip-salt';

const PASSWORD = 'correct-horse-battery';

before(async () => {
  db = await createTestDatabase('test_auth4');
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

interface Options {
  method?: string;
  body?: unknown;
  cookie?: string;
  userAgent?: string;
}

async function call(path: string, options: Options = {}) {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.cookie) headers.Cookie = options.cookie;
  if (options.userAgent) headers['User-Agent'] = options.userAgent;

  const response = await fetch(`${base}${path}`, {
    method: options.method ?? 'POST',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  return {
    status: response.status,
    data: text ? JSON.parse(text) : null,
    cookie:
      (response.headers.getSetCookie?.() ?? [])
        .find(value => value.startsWith('chess_session='))
        ?.split(';')[0] ?? '',
  };
}

async function signUpVerified(email: string, name = 'Phase Four'): Promise<void> {
  const registered = await call('/api/auth/register', {
    body: { email, password: PASSWORD, displayName: name },
  });
  assert.equal(registered.status, 201);
  const verified = await call('/api/auth/verify-email', {
    body: { token: registered.data.devToken },
  });
  assert.equal(verified.status, 200);
}

async function signIn(email: string) {
  const login = await call('/api/auth/login', { body: { email, password: PASSWORD } });
  assert.equal(login.status, 200);
  return login;
}

async function me(cookie: string): Promise<number> {
  const response = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } });
  return response.status;
}

async function userId(email: string): Promise<string> {
  const user = await prisma.user.findUnique({ where: { email } });
  assert.ok(user, `${email} exists`);
  return user.id;
}

/** Give an account a staff role exactly as the migration would. */
async function grantRole(email: string, role: string): Promise<void> {
  const id = await userId(email);
  await prisma.userRole.upsert({
    where: { userId_role: { userId: id, role } },
    update: {},
    create: { userId: id, role, assignedAt: new Date() },
  });
  await prisma.user.update({
    where: { id },
    data: { role: role === 'super_admin' ? 'super_admin' : role === 'admin' ? 'admin' : 'learner' },
  });
}

async function revokeAllRoles(email: string): Promise<void> {
  const id = await userId(email);
  await prisma.userRole.deleteMany({ where: { userId: id } });
  await prisma.user.update({ where: { id }, data: { role: 'learner' } });
}

test('phase 4: email change, session expiry and RBAC', async t => {
  await t.test('an email change needs the password and a link to the new address', async () => {
    await signUpVerified('old@example.com');
    await signUpVerified('taken@example.com');
    const login = await signIn('old@example.com');

    const wrong = await call('/api/auth/email/change', {
      cookie: login.cookie,
      body: { email: 'new@example.com', password: 'not-the-password' },
    });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.data.error.code, 'invalid_credentials');

    const anonymous = await call('/api/auth/email/change', {
      body: { email: 'new@example.com', password: PASSWORD },
    });
    assert.equal(anonymous.status, 401);

    const used = await call('/api/auth/email/change', {
      cookie: login.cookie,
      body: { email: 'taken@example.com', password: PASSWORD },
    });
    assert.equal(used.status, 409);
    assert.equal(used.data.error.code, 'email_taken');

    const requested = await call('/api/auth/email/change', {
      cookie: login.cookie,
      body: { email: 'New@Example.com', password: PASSWORD },
    });
    assert.equal(requested.status, 200);
    assert.equal(requested.data.pendingEmail, 'new@example.com');
    assert.ok(requested.data.devToken);

    // Nothing changed until the link is opened.
    const unchanged = await prisma.user.findUnique({ where: { email: 'old@example.com' } });
    assert.ok(unchanged, 'the current address stays valid');

    const confirmed = await call('/api/auth/email/confirm', {
      body: { token: requested.data.devToken },
    });
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.data.email, 'new@example.com');

    assert.equal(await me(login.cookie), 401, 'the identity change closes every session');
    const moved = await prisma.user.findUnique({ where: { email: 'new@example.com' } });
    assert.ok(moved?.emailVerifiedAt, 'the new address is verified');
    assert.equal(await prisma.user.findUnique({ where: { email: 'old@example.com' } }), null);
    const emailRows = await prisma.userEmail.findMany({ where: { userId: moved!.id } });
    assert.equal(emailRows.filter(row => row.isPrimary).length, 1);
    assert.equal(emailRows.find(row => row.isPrimary)?.email, 'new@example.com');

    const reuse = await call('/api/auth/email/confirm', { body: { token: requested.data.devToken } });
    assert.equal(reuse.status, 400, 'the link works once');

    const relogin = await signIn('new@example.com');
    assert.equal(await me(relogin.cookie), 200);
  });

  await t.test('the absolute expiry caps a session that stays active', async () => {
    await signUpVerified('expiry@example.com');
    const login = await signIn('expiry@example.com');
    assert.equal(await me(login.cookie), 200);

    const id = await userId('expiry@example.com');
    const now = Date.now();

    // Idle expiry slides forward, but never past the absolute cap.
    const absolute = new Date(now + 2 * 86_400_000);
    await prisma.session.updateMany({
      where: { userId: id },
      data: {
        expiresAt: new Date(now + 86_400_000),
        absoluteExpiresAt: absolute,
        lastUsedAt: new Date(now - 10 * 60 * 1000),
      },
    });
    assert.equal(await me(login.cookie), 200);
    const slid = await prisma.session.findFirst({ where: { userId: id } });
    assert.ok(slid);
    assert.equal(
      Math.abs(slid.expiresAt.getTime() - absolute.getTime()) < 2_000,
      true,
      'the idle window stops at the absolute cap',
    );

    // A session past the cap stops working even with a valid idle window.
    await prisma.session.updateMany({
      where: { userId: id },
      data: {
        expiresAt: new Date(now + 86_400_000),
        absoluteExpiresAt: new Date(now - 1_000),
      },
    });
    assert.equal(await me(login.cookie), 401);
    assert.equal(await prisma.session.count({ where: { userId: id } }), 0, 'the dead row is removed');
  });

  await t.test('permissions are read from the database on every request', async () => {
    await signUpVerified('staff@example.com');
    await signUpVerified('player@example.com');
    await signUpVerified('target@example.com');

    const player = await signIn('player@example.com');
    const denied = await call('/api/admin/overview', { method: 'GET', cookie: player.cookie });
    assert.equal(denied.status, 403);
    assert.match(denied.data.error.message, /admin\.access/, 'the missing permission is named');

    await grantRole('staff@example.com', 'admin');
    const staff = await signIn('staff@example.com');
    const allowed = await call('/api/admin/access', { method: 'GET', cookie: staff.cookie });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.data.role, 'admin');
    assert.ok(allowed.data.permissions.includes('users.read'));
    assert.equal(allowed.data.permissions.includes('roles.manage'), false);

    const overview = await call('/api/admin/overview', { method: 'GET', cookie: staff.cookie });
    assert.equal(overview.status, 200);

    // A plain administrator cannot create another administrator.
    const targetId = await userId('target@example.com');
    const escalate = await call(`/api/admin/users/${targetId}`, {
      method: 'PATCH',
      cookie: staff.cookie,
      body: { role: 'admin' },
    });
    assert.equal(escalate.status, 403);

    // Revoking the role takes effect on the next request, with the same cookie.
    await revokeAllRoles('staff@example.com');
    const afterRevoke = await call('/api/admin/access', { method: 'GET', cookie: staff.cookie });
    assert.equal(afterRevoke.status, 403);
    assert.equal(await me(staff.cookie), 200, 'the session itself stays valid');
  });

  await t.test('only a super administrator changes staff roles', async () => {
    await signUpVerified('root@example.com');
    await grantRole('root@example.com', 'super_admin');
    const root = await signIn('root@example.com');

    const access = await call('/api/admin/access', { method: 'GET', cookie: root.cookie });
    assert.equal(access.status, 200);
    assert.equal(access.data.role, 'super_admin');
    assert.ok(access.data.permissions.includes('roles.manage'));

    const targetId = await userId('target@example.com');
    const promoted = await call(`/api/admin/users/${targetId}`, {
      method: 'PATCH',
      cookie: root.cookie,
      body: { role: 'admin' },
    });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.data.role, 'admin');

    const rows = await prisma.userRole.findMany({ where: { userId: targetId } });
    assert.deepEqual(rows.map(row => row.role), ['admin'], 'user_roles is the source of truth');

    const audit = await call('/api/admin/audit', { method: 'GET', cookie: root.cookie });
    assert.equal(audit.status, 200);
    assert.ok(audit.data.items.some((item: { action: string }) => item.action === 'user.role'));
  });
});
