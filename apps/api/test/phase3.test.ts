/**
 * phase3.test.ts — Phase 3 over real HTTP: device sessions with remote revoke,
 * TOTP second factor, replay protection and single-use recovery codes.
 */

import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaClient } from '@prisma/client';
import { createApiApplication } from '../src/bootstrap';
import { totpCode } from '../src/auth/totp';
import { createTestDatabase, removeTestDatabase, type TestDatabase } from './helpers';

let app: NestExpressApplication;
let base = '';
let db: TestDatabase;
let prisma: PrismaClient;

process.env.MAIL_DRIVER = 'log';
process.env.MAIL_EXPOSE_DEV_TOKENS = 'true';
process.env.MFA_ENCRYPTION_KEY = 'phase-3-test-encryption-key';
process.env.IP_HASH_SALT = 'phase-3-test-ip-salt';

const PASSWORD = 'correct-horse-battery';

/** Kept between subtests: the plaintext secret only exists in the setup reply. */
let mfaSecret = '';

before(async () => {
  db = await createTestDatabase('test_auth3');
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

async function signUpVerified(email: string): Promise<void> {
  const registered = await call('/api/auth/register', {
    body: { email, password: PASSWORD, displayName: 'Phase Three' },
  });
  assert.equal(registered.status, 201);
  const verified = await call('/api/auth/verify-email', {
    body: { token: registered.data.devToken },
  });
  assert.equal(verified.status, 200);
}

async function signIn(email: string, userAgent = 'TestDevice/1.0') {
  const login = await call('/api/auth/login', { body: { email, password: PASSWORD }, userAgent });
  assert.equal(login.status, 200);
  return login;
}

async function me(cookie: string): Promise<number> {
  const response = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } });
  return response.status;
}

function wrongCode(valid: string): string {
  return valid.startsWith('0') ? `1${valid.slice(1)}` : `0${valid.slice(1)}`;
}

test('phase 3: device sessions and TOTP second factor', async t => {
  await t.test('sessions are listed per device and can be closed remotely', async () => {
    await signUpVerified('devices@example.com');

    const laptop = await signIn('devices@example.com', 'LaptopBrowser/1.0');
    const phone = await signIn('devices@example.com', 'PhoneBrowser/2.0');
    assert.ok(laptop.cookie && phone.cookie);

    const list = await call('/api/auth/sessions', { method: 'GET', cookie: laptop.cookie });
    assert.equal(list.status, 200);
    assert.equal(list.data.sessions.length, 2);
    assert.equal(list.data.sessions.filter((session: { current: boolean }) => session.current).length, 1);
    assert.ok(
      list.data.sessions.some(
        (session: { userAgent: string | null }) => session.userAgent === 'PhoneBrowser/2.0',
      ),
      'the device label is stored',
    );
    assert.ok(
      list.data.sessions.every(
        (session: { id: string }) => typeof session.id === 'string' && session.id.length > 0,
      ),
      'each session has a public id',
    );

    const phoneSession = list.data.sessions.find(
      (session: { userAgent: string | null }) => session.userAgent === 'PhoneBrowser/2.0',
    );
    assert.ok(phoneSession);
    const revoked = await call(`/api/auth/sessions/${phoneSession.id}`, {
      method: 'DELETE',
      cookie: laptop.cookie,
    });
    assert.equal(revoked.status, 200);
    assert.equal(revoked.data.ok, true);
    assert.equal(await me(phone.cookie), 401, 'the closed device stops working');
    assert.equal(await me(laptop.cookie), 200, 'the caller keeps its session');

    const stored = await prisma.session.findFirst({
      where: { userId: (await prisma.user.findUnique({ where: { email: 'devices@example.com' } }))!.id },
    });
    assert.ok(stored?.ipHash && stored.ipHash.length === 64, 'the address is stored as a hash');
    assert.equal(stored?.userAgent, 'LaptopBrowser/1.0');
  });

  await t.test('another account cannot close a session it does not own', async () => {
    await signUpVerified('owner@example.com');
    await signUpVerified('intruder@example.com');
    const owner = await signIn('owner@example.com', 'OwnerDevice/1.0');
    const intruder = await signIn('intruder@example.com', 'IntruderDevice/1.0');

    const list = await call('/api/auth/sessions', { method: 'GET', cookie: owner.cookie });
    const target = list.data.sessions[0];
    const attempt = await call(`/api/auth/sessions/${target.id}`, {
      method: 'DELETE',
      cookie: intruder.cookie,
    });
    assert.equal(attempt.status, 404);
    assert.equal(await me(owner.cookie), 200);
  });

  await t.test('revoke-others keeps the current device only', async () => {
    await signUpVerified('others@example.com');
    const current = await signIn('others@example.com', 'KeepMe/1.0');
    const other = await signIn('others@example.com', 'CloseMe/1.0');

    const result = await call('/api/auth/sessions/revoke-others', {
      cookie: current.cookie,
    });
    assert.equal(result.status, 200);
    assert.equal(result.data.revoked, 1);
    assert.equal(await me(other.cookie), 401);
    assert.equal(await me(current.cookie), 200);
  });

  await t.test('MFA setup stores an encrypted secret and needs the password', async () => {
    await signUpVerified('totp@example.com');
    const login = await signIn('totp@example.com', 'Enroller/1.0');

    const status = await call('/api/auth/mfa', { method: 'GET', cookie: login.cookie });
    assert.equal(status.status, 200);
    assert.equal(status.data.enabled, false);

    const anonymous = await call('/api/auth/mfa/setup', { body: { password: PASSWORD } });
    assert.equal(anonymous.status, 401);

    const wrong = await call('/api/auth/mfa/setup', {
      cookie: login.cookie,
      body: { password: 'not-the-password' },
    });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.data.error.code, 'invalid_credentials');

    const setup = await call('/api/auth/mfa/setup', {
      cookie: login.cookie,
      body: { password: PASSWORD },
    });
    assert.equal(setup.status, 200);
    assert.match(setup.data.secret, /^[A-Z2-7]{16,}$/);
    mfaSecret = setup.data.secret;
    assert.ok(setup.data.otpauthUrl.startsWith('otpauth://totp/'));
    assert.ok(setup.data.otpauthUrl.includes(encodeURIComponent('Shatria:totp@example.com')));

    const user = await prisma.user.findUnique({ where: { email: 'totp@example.com' } });
    const credential = await prisma.mfaCredential.findUnique({ where: { userId: user!.id } });
    assert.ok(credential?.secret.startsWith('v1.'), 'the secret is encrypted at rest');
    assert.ok(!credential?.secret.includes(setup.data.secret), 'the plaintext secret is not stored');
    assert.equal(credential?.enabledAt, null);

    const invalid = await call('/api/auth/mfa/enable', {
      cookie: login.cookie,
      body: { code: wrongCode(totpCode(setup.data.secret)) },
    });
    assert.equal(invalid.status, 401);
    assert.equal(invalid.data.error.code, 'invalid_mfa_code');

    const enabled = await call('/api/auth/mfa/enable', {
      cookie: login.cookie,
      body: { code: totpCode(setup.data.secret) },
    });
    assert.equal(enabled.status, 200);
    assert.equal(enabled.data.enabled, true);
    assert.equal(enabled.data.recoveryCodes.length, 10);
    assert.ok(
      enabled.data.recoveryCodes.every((code: string) => /^[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(code)),
    );

    const after = await call('/api/auth/mfa', { method: 'GET', cookie: login.cookie });
    assert.equal(after.data.enabled, true);
    assert.equal(after.data.recoveryCodesRemaining, 10);
  });

  await t.test('a password alone cannot sign in once MFA is on', async () => {
    const login = await call('/api/auth/login', {
      body: { email: 'totp@example.com', password: PASSWORD },
      userAgent: 'LoginAttempt/1.0',
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.mfaRequired, true);
    assert.equal(login.cookie, '', 'no session before the second factor');
    assert.ok(login.data.challenge);
  });

  await t.test('the challenge accepts a TOTP code once and rejects replay', async () => {
    // Enrolling counted as a use, so the next code cannot be the same step.
    const code = totpCode(mfaSecret, Date.now() + 30_000);
    const first = await call('/api/auth/login', {
      body: { email: 'totp@example.com', password: PASSWORD },
    });
    assert.equal(first.data.mfaRequired, true);

    const wrong = await call('/api/auth/login/mfa', {
      body: { challenge: first.data.challenge, code: wrongCode(code) },
    });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.data.error.code, 'invalid_mfa_code');

    const accepted = await call('/api/auth/login/mfa', {
      body: { challenge: first.data.challenge, code },
      userAgent: 'TotpDevice/1.0',
    });
    assert.equal(accepted.status, 200);
    assert.ok(accepted.cookie);
    assert.equal(await me(accepted.cookie), 200);

    const second = await call('/api/auth/login', {
      body: { email: 'totp@example.com', password: PASSWORD },
    });
    const replay = await call('/api/auth/login/mfa', {
      body: { challenge: second.data.challenge, code },
    });
    assert.equal(replay.status, 401, 'the same code cannot open a second session');
    assert.equal(replay.data.error.code, 'invalid_mfa_code');
  });

  await t.test('recovery codes work once and disable the second factor safely', async () => {
    await signUpVerified('recovery@example.com');
    const login = await signIn('recovery@example.com', 'RecoveryDevice/1.0');
    const setup = await call('/api/auth/mfa/setup', {
      cookie: login.cookie,
      body: { password: PASSWORD },
    });
    const enabled = await call('/api/auth/mfa/enable', {
      cookie: login.cookie,
      body: { code: totpCode(setup.data.secret) },
    });
    assert.equal(enabled.status, 200);

    const first = await call('/api/auth/login', {
      body: { email: 'recovery@example.com', password: PASSWORD },
    });
    assert.equal(first.data.mfaRequired, true);

    const wrong = await call('/api/auth/login/mfa', {
      body: { challenge: first.data.challenge, code: '000000' },
    });
    assert.equal(wrong.status, 401);

    const recoveryCode = enabled.data.recoveryCodes[0];
    const accepted = await call('/api/auth/login/mfa', {
      body: { challenge: first.data.challenge, code: recoveryCode },
      userAgent: 'RecoveredDevice/1.0',
    });
    assert.equal(accepted.status, 200);
    assert.ok(accepted.cookie);
    assert.equal(await me(accepted.cookie), 200);

    const reusedChallenge = await call('/api/auth/login/mfa', {
      body: { challenge: first.data.challenge, code: recoveryCode },
    });
    assert.equal(reusedChallenge.status, 400, 'the challenge is single use');

    const second = await call('/api/auth/login', {
      body: { email: 'recovery@example.com', password: PASSWORD },
    });
    const reusedCode = await call('/api/auth/login/mfa', {
      body: { challenge: second.data.challenge, code: recoveryCode },
    });
    assert.equal(reusedCode.status, 401, 'a recovery code works once');

    const regenerated = await call('/api/auth/mfa/recovery-codes', {
      cookie: accepted.cookie,
      body: { password: PASSWORD },
    });
    assert.equal(regenerated.status, 200);
    assert.equal(regenerated.data.recoveryCodes.length, 10);
    assert.notEqual(regenerated.data.recoveryCodes[0], recoveryCode);

    const remains = await call('/api/auth/mfa', { method: 'GET', cookie: accepted.cookie });
    assert.equal(remains.data.recoveryCodesRemaining, 10, 'old codes are replaced');

    const disabled = await call('/api/auth/mfa/disable', {
      cookie: accepted.cookie,
      body: { password: PASSWORD, code: regenerated.data.recoveryCodes[0] },
    });
    assert.equal(disabled.status, 200);
    assert.equal(disabled.data.ok, true);

    const plain = await call('/api/auth/login', {
      body: { email: 'recovery@example.com', password: PASSWORD },
    });
    assert.equal(plain.status, 200);
    assert.ok(plain.cookie, 'without MFA the login opens the session directly');
    assert.equal(plain.data.mfaRequired, undefined);

    const status = await call('/api/auth/mfa', { method: 'GET', cookie: plain.cookie });
    assert.equal(status.data.enabled, false);
  });
});
