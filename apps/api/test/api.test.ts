/**
 * api.test.ts — End-to-end suite over real HTTP against the Nest app.
 *
 * An isolated PostgreSQL schema and an ephemeral port keep every run independent.
 * Cookies are managed by hand because Node's fetch has no cookie jar.
 */

import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createApiApplication } from '../src/bootstrap';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestDatabase, removeTestDatabase, type TestDatabase } from './helpers';

let app: NestExpressApplication;
let base = '';
let db: TestDatabase;
let cookie = '';

// The console mail driver is how the test app reads the verification link.
process.env.MAIL_DRIVER = 'log';
process.env.MAIL_EXPOSE_DEV_TOKENS = 'true';

before(async () => {
  db = await createTestDatabase('test_api');
  process.env.DATABASE_URL = db.url;
  app = await createApiApplication({ staticDir: null, logger: false });
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address() as AddressInfo;
  base = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await app.close();
  await removeTestDatabase(db);
});

async function call(
  path: string,
  { method = 'GET', body, auth = true }: { method?: string; body?: unknown; auth?: boolean } = {},
) {
  const headers: Record<string, string> = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (auth && cookie) headers.Cookie = cookie;
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  const setCookie = response.headers.getSetCookie?.() ?? [];
  return { status: response.status, data, setCookie };
}

function rememberCookie(response: { setCookie: string[] }): void {
  for (const value of response.setCookie) {
    if (value.startsWith('chess_session=')) cookie = value.split(';')[0];
  }
}

/**
 * Full sign-up: register (pending), verify with the email link, then sign in.
 * Registration no longer opens a session, so every test starts here.
 */
async function signUpVerified(
  email: string,
  password: string,
  displayName?: string,
): Promise<{ registered: Awaited<ReturnType<typeof call>>; login: Awaited<ReturnType<typeof call>> }> {
  const registered = await call('/api/auth/register', {
    method: 'POST',
    body: { email, password, displayName },
    auth: false,
  });
  assert.equal(registered.status, 201, 'registration succeeds');
  assert.equal(registered.data.verificationRequired, true);
  assert.equal(registered.setCookie.length, 0, 'no session before verification');
  if (!registered.data.devToken) throw new Error('verification token missing in the test app');

  const verified = await call('/api/auth/verify-email', {
    method: 'POST',
    body: { token: registered.data.devToken },
    auth: false,
  });
  assert.equal(verified.status, 200, 'the verification link activates the account');

  const login = await call('/api/auth/login', {
    method: 'POST',
    body: { email, password },
    auth: false,
  });
  assert.equal(login.status, 200, 'a verified account can sign in');
  rememberCookie(login);
  return { registered, login };
}

test('accounts, progression, shop and history', async t => {
  await t.test('health is public', async () => {
    const health = await call('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);
  });

  await t.test('every response carries the baseline security headers', async () => {
    const response = await fetch(`${base}/api/health`);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.equal(response.headers.get('x-powered-by'), null);
    const csp = response.headers.get('content-security-policy') ?? '';
    assert.match(csp, /script-src 'self'(;|$)/, 'no inline or third-party scripts');
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /object-src 'none'/);
  });

  await t.test('register creates a pending account, and the email link activates it', async () => {
    const registered = await call('/api/auth/register', {
      method: 'POST',
      body: { email: 'learner@example.com', password: 'correct-horse', displayName: 'Ada' },
      auth: false,
    });
    assert.equal(registered.status, 201);
    assert.equal(registered.data.verificationRequired, true);
    assert.equal(registered.setCookie.length, 0, 'registration opens no session');

    // The password is right, but the address is not verified yet.
    const blocked = await call('/api/auth/login', {
      method: 'POST',
      body: { email: 'learner@example.com', password: 'correct-horse' },
      auth: false,
    });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.error.code, 'email_not_verified');

    assert.ok(registered.data.devToken);
    const verified = await call('/api/auth/verify-email', {
      method: 'POST',
      body: { token: registered.data.devToken },
      auth: false,
    });
    assert.equal(verified.status, 200);

    const login = await call('/api/auth/login', {
      method: 'POST',
      body: { email: 'learner@example.com', password: 'correct-horse' },
      auth: false,
    });
    assert.equal(login.status, 200);
    assert.ok(login.setCookie.some(value => value.startsWith('chess_session=')));
    rememberCookie(login);

    assert.equal(login.data.user.displayName, 'Ada');
    assert.equal(login.data.user.status, 'active');
    assert.equal(login.data.account.coins, 120);
    assert.equal(login.data.account.level, 1);
    assert.equal(login.data.account.reputation, 30);
    assert.deepEqual(login.data.loadout, {
      board: 'board-classic',
      pieces: 'pieces-classic',
      avatar: 'avatar-pawn',
    });
    assert.ok(login.data.inventory.includes('board-classic'));
    assert.ok(login.data.items.length >= 12);
  });

  await t.test('session lookup works and rejects anonymous callers', async () => {
    const anonymous = await call('/api/auth/me', { auth: false });
    assert.equal(anonymous.status, 401);
    const me = await call('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, 'learner@example.com');
  });

  await t.test('duplicate email and short password are rejected', async () => {
    const duplicate = await call('/api/auth/register', {
      method: 'POST',
      body: { email: 'learner@example.com', password: 'another-pass' },
    });
    assert.equal(duplicate.status, 409);
    const short = await call('/api/auth/register', {
      method: 'POST',
      body: { email: 'new@example.com', password: 'short' },
    });
    assert.equal(short.status, 400);
  });

  await t.test('completeLesson rewards the first completion only', async () => {
    const first = await call('/api/progress/lesson', {
      method: 'POST',
      body: { lessonId: 'l0-first-steps', title: 'First steps', levelId: 0, score: 1 },
    });
    assert.equal(first.status, 201);
    assert.equal(first.data.event.firstTime, true);
    assert.equal(first.data.event.xp, 40);
    assert.equal(first.data.event.coins, 20);
    assert.equal(first.data.account.lessonsCompleted, 1);
    assert.equal(first.data.account.coins, 140);

    const replay = await call('/api/progress/lesson', {
      method: 'POST',
      body: { lessonId: 'l0-first-steps', score: 1 },
    });
    assert.equal(replay.data.event.firstTime, false);
    assert.equal(replay.data.event.coins, 4);
    assert.equal(replay.data.account.lessonsCompleted, 1);
    assert.equal(replay.data.account.coins, 144);
  });

  await t.test('exercise answers sync and pay XP only on the first correct one', async () => {
    const guest = await call('/api/progress', { auth: false });
    assert.equal(guest.status, 401);

    const wrong = await call('/api/progress/exercise', {
      method: 'POST',
      body: { exerciseKey: 'l0-first-steps:0', correct: false },
    });
    assert.equal(wrong.status, 201);
    assert.equal(wrong.data.event.firstCorrect, false);
    assert.equal(wrong.data.event.xp, 0);

    const right = await call('/api/progress/exercise', {
      method: 'POST',
      body: { exerciseKey: 'l0-first-steps:0', correct: true },
    });
    assert.equal(right.data.event.firstCorrect, true);
    assert.equal(right.data.event.xp, 2);

    const again = await call('/api/progress/exercise', {
      method: 'POST',
      body: { exerciseKey: 'l0-first-steps:0', correct: true },
    });
    assert.equal(again.data.event.firstCorrect, false);
    assert.equal(again.data.event.xp, 0);

    const progress = await call('/api/progress');
    assert.equal(progress.status, 200);
    assert.equal(progress.data.totals.lessons, 1);
    assert.equal(progress.data.totals.exercises, 1);
    assert.equal(progress.data.exercises[0].attempts, 3);
    assert.equal(progress.data.exercises[0].correct, 2);
    assert.equal(progress.data.exercises[0].firstCorrect, true);
    assert.equal(progress.data.lessons[0].attempts, 2, 'the lesson replay was counted');
  });

  await t.test('tactic updates the authoritative tactics rating', async () => {
    const solve = await call('/api/progress/tactic', {
      method: 'POST',
      body: { puzzleId: 'puzzle-1', rating: 800, solved: true, timeMs: 4200, hintsUsed: 0 },
    });
    assert.equal(solve.status, 201);
    assert.equal(solve.data.event.firstSolve, true);
    assert.equal(solve.data.account.tacticsRating, 816);
    assert.equal(solve.data.account.tacticsSolved, 1);
    assert.equal(solve.data.account.coins, 156);
    assert.ok(solve.data.account.xp > 50);
  });

  await t.test('finished game updates rating, stats and history once', async () => {
    const body = {
      gameId: 'game-abc',
      outcome: 'win',
      mode: 'pvb',
      moves: 34,
      accuracy: 82.5,
      botId: 'level-3',
      opponent: 'Easy',
      playerColor: 'w',
      pgn: '[Result "1-0"]',
    };
    const game = await call('/api/progress/game', { method: 'POST', body });
    assert.equal(game.status, 201);
    assert.equal(game.data.event.delta, 18);
    assert.equal(game.data.account.rating, 818);
    assert.equal(game.data.account.wins, 1);
    assert.equal(game.data.account.gamesPlayed, 1);
    assert.equal(game.data.account.coins, 171);

    const retry = await call('/api/progress/game', { method: 'POST', body });
    assert.equal(retry.data.event.duplicate, true);
    assert.equal(retry.data.account.gamesPlayed, 1);
    assert.equal(retry.data.account.coins, 171);

    const history = await call('/api/account/games');
    assert.equal(history.data.games.length, 1);
    assert.equal(history.data.games[0].outcome, 'win');
    assert.equal(history.data.games[0].moves, 34);

    const ledger = await call('/api/account/ledger');
    assert.ok(ledger.data.entries.some((entry: { kind: string }) => entry.kind === 'game'));
  });

  await t.test('shop sells once, equips and rejects unaffordable items', async () => {
    const shop = await call('/api/shop');
    assert.equal(shop.status, 200);
    assert.ok(shop.data.items.some((item: { id: string }) => item.id === 'board-neon'));

    const buy = await call('/api/shop/purchase', {
      method: 'POST',
      body: { itemId: 'avatar-knight' },
    });
    assert.equal(buy.status, 201);
    assert.equal(buy.data.account.coins, 111);
    assert.ok(buy.data.inventory.includes('avatar-knight'));

    const again = await call('/api/shop/purchase', {
      method: 'POST',
      body: { itemId: 'avatar-knight' },
    });
    assert.equal(again.status, 409);

    const unaffordable = await call('/api/shop/purchase', {
      method: 'POST',
      body: { itemId: 'board-neon' },
    });
    assert.equal(unaffordable.status, 402);

    const equip = await call('/api/shop/equip', {
      method: 'POST',
      body: { itemId: 'avatar-knight' },
    });
    assert.equal(equip.status, 200);
    assert.equal(equip.data.loadout.avatar, 'avatar-knight');
    assert.equal(equip.data.user.avatar, '♞');

    const unowned = await call('/api/shop/equip', {
      method: 'POST',
      body: { itemId: 'board-midnight' },
    });
    assert.equal(unowned.status, 403);
  });

  await t.test('profile update and leaderboard reflect the account', async () => {
    const hidden = await call('/api/leaderboard', { auth: false });
    assert.equal(hidden.data.players.length, 0, 'players are hidden until they opt in');

    const patch = await call('/api/account/profile', {
      method: 'PATCH',
      body: { displayName: 'Ada L.', leaderboardOptIn: true },
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.data.user.displayName, 'Ada L.');

    const board = await call('/api/leaderboard', { auth: false });
    assert.equal(board.status, 200);
    assert.equal(board.data.players[0].displayName, 'Ada L.');
    assert.equal(board.data.players[0].rating, 818);
    assert.equal(board.data.players[0].reputation > 30, true);
  });

  await t.test('public profile is opt-in, needs a handle and hides private data', async () => {
    const early = await call('/api/account/profile', { method: 'PATCH', body: { profileVisibility: 'public' } });
    assert.equal(early.status, 400);
    assert.equal(early.data.error.code, 'handle_required');

    const bad = await call('/api/account/profile', { method: 'PATCH', body: { handle: 'a b' } });
    assert.equal(bad.status, 400);
    const reserved = await call('/api/account/profile', { method: 'PATCH', body: { handle: 'Admin' } });
    assert.equal(reserved.data.error.code, 'reserved_handle');

    const privateYet = await call('/api/account/profile', { method: 'PATCH', body: { handle: '@Ada_L' } });
    assert.equal(privateYet.status, 200);
    assert.equal(privateYet.data.user.handle, 'ada_l');
    assert.equal(privateYet.data.user.profileVisibility, 'private');
    const hidden = await call('/api/public/profiles/ada_l', { auth: false });
    assert.equal(hidden.status, 404);
    const missing = await call('/api/public/profiles/nobody_here', { auth: false });
    assert.equal(missing.status, 404);
    assert.deepEqual(hidden.data, missing.data, 'private and missing look identical');

    const made = await call('/api/account/profile', {
      method: 'PATCH',
      body: { profileVisibility: 'public', bio: 'Learning the Sicilian.' },
    });
    assert.equal(made.status, 200);
    const profile = await call('/api/public/profiles/ADA_L', { auth: false });
    assert.equal(profile.status, 200);
    assert.equal(profile.data.profile.displayName, 'Ada L.');
    assert.equal(profile.data.profile.bio, 'Learning the Sicilian.');
    assert.equal(profile.data.profile.stats.rating, 818);
    assert.equal(JSON.stringify(profile.data).includes('learner@example.com'), false, 'no email leaks');
    assert.equal(JSON.stringify(profile.data).includes('pgn'), false, 'no PGN in the public payload');

    const board = await call('/api/leaderboard?category=tactics', { auth: false });
    assert.equal(board.data.category, 'tactics');
    assert.equal(board.data.players[0].handle, 'ada_l');
    const fallback = await call('/api/leaderboard?category=nope', { auth: false });
    assert.equal(fallback.data.category, 'rating');

    await call('/api/account/profile', { method: 'PATCH', body: { profileVisibility: 'private' } });
    const closed = await call('/api/public/profiles/ada_l', { auth: false });
    assert.equal(closed.status, 404);
    const board2 = await call('/api/leaderboard', { auth: false });
    assert.equal(board2.data.players[0].handle, null, 'private profiles are not linked from the ranking');
  });

  await t.test('saved games carry their PGN, can be shared read-only and revoked', async () => {
    const list = await call('/api/account/games?limit=100');
    const game = list.data.games[0];
    assert.equal(game.pgn, '[Result "1-0"]');
    assert.equal(game.shareToken, null);

    const accuracy = await call(`/api/account/games/${game.id}`, { method: 'PATCH', body: { accuracy: 87.46 } });
    assert.equal(accuracy.status, 200);
    const tooHigh = await call(`/api/account/games/${game.id}`, { method: 'PATCH', body: { accuracy: 140 } });
    assert.equal(tooHigh.status, 400);
    const missing = await call('/api/account/games/nope/share', { method: 'POST' });
    assert.equal(missing.status, 404);

    const shared = await call(`/api/account/games/${game.id}/share`, { method: 'POST' });
    assert.equal(shared.status, 201);
    const token = shared.data.token as string;
    assert.match(token, /^[A-Za-z0-9_-]{12,}$/);
    const again = await call(`/api/account/games/${game.id}/share`, { method: 'POST' });
    assert.equal(again.data.token, token, 'sharing twice keeps the same link');

    const view = await call(`/api/public/games/${token}`, { auth: false });
    assert.equal(view.status, 200);
    assert.equal(view.data.game.pgn, '[Result "1-0"]');
    assert.equal(view.data.game.accuracy, 87.5);
    assert.equal(view.data.game.player.displayName, 'Ada L.');
    assert.equal(view.data.game.player.handle, null, 'private profile: no handle on the shared game');
    assert.equal(JSON.stringify(view.data).includes('learner@example.com'), false);

    const bad = await call('/api/public/games/short', { auth: false });
    assert.equal(bad.status, 404);

    const revoke = await call(`/api/account/games/${game.id}/share`, { method: 'DELETE' });
    assert.equal(revoke.status, 204);
    const gone = await call(`/api/public/games/${token}`, { auth: false });
    assert.equal(gone.status, 404);
  });

  await t.test('import merges offline learning without paying rewards again', async () => {
    const before = await call('/api/auth/me');
    const payload = {
      lessons: [
        {
          lessonId: 'l1-offline-a',
          title: 'Offline A',
          levelId: 1,
          attempts: 4,
          bestScore: 0.8,
          completedAt: '2026-01-02T10:00:00.000Z',
        },
        {
          lessonId: 'l1-offline-b',
          attempts: 1,
          bestScore: 1,
          completedAt: '2026-01-03T10:00:00.000Z',
        },
      ],
      exercises: [
        {
          key: 'l1-offline-a:0',
          attempts: 3,
          correct: 2,
          firstCorrect: true,
          lastAt: '2026-01-02T10:05:00.000Z',
        },
        {
          key: 'l1-offline-a:1',
          attempts: 1,
          correct: 0,
          firstCorrect: false,
          lastAt: '2026-01-02T10:06:00.000Z',
        },
      ],
    };

    const imported = await call('/api/progress/import', { method: 'POST', body: payload });
    assert.equal(imported.status, 200);
    assert.equal(imported.data.account.xp, before.data.account.xp, 'history import pays no XP');
    assert.equal(imported.data.account.lessonsCompleted, 3);
    assert.equal(imported.data.progress.totals.lessons, 3);
    assert.equal(imported.data.progress.totals.exercises, 3);
    assert.equal(
      imported.data.progress.lessons.find(
        (lesson: { lessonId: string }) => lesson.lessonId === 'l1-offline-a',
      ).attempts,
      4,
    );

    const retry = await call('/api/progress/import', { method: 'POST', body: payload });
    assert.equal(retry.data.account.lessonsCompleted, 3, 'import is idempotent');
    assert.equal(retry.data.progress.totals.exercises, 3);
    assert.equal(
      retry.data.progress.lessons.find(
        (lesson: { lessonId: string }) => lesson.lessonId === 'l1-offline-a',
      ).attempts,
      4,
    );
  });

  await t.test('logout invalidates the session', async () => {
    const logout = await call('/api/auth/logout', { method: 'POST' });
    assert.equal(logout.status, 204);
    const stale = await call('/api/auth/me');
    assert.equal(stale.status, 401);
  });

  await t.test('login with the wrong password fails and the right one succeeds', async () => {
    const wrong = await call('/api/auth/login', {
      method: 'POST',
      body: { email: 'learner@example.com', password: 'nope-nope' },
    });
    assert.equal(wrong.status, 401);

    const login = await call('/api/auth/login', {
      method: 'POST',
      body: { email: 'learner@example.com', password: 'correct-horse' },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.account.gamesPlayed, 1);
    rememberCookie(login);
    const me = await call('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.data.user.displayName, 'Ada L.');
  });
});

test('friends: requests, privacy, blocking and friends ranking', async t => {
  const saved = cookie;
  const sessions: Record<string, string> = {};
  const as = (name: string) => {
    cookie = sessions[name];
  };
  const signUp = async (name: string, handle: string, visibility: 'public' | 'private') => {
    cookie = '';
    await signUpVerified(`${name}@friends.test`, 'correct-horse', name);
    sessions[name] = cookie;
    const patch = await call('/api/account/profile', { method: 'PATCH', body: { handle, profileVisibility: visibility } });
    assert.equal(patch.status, 200);
  };

  await signUp('Ana', 'ana_chess', 'public');
  await signUp('Beto', 'beto_chess', 'public');
  await signUp('Cleo', 'cleo_hidden', 'private');

  await t.test('guests cannot use friends', async () => {
    cookie = '';
    assert.equal((await call('/api/friends')).status, 401);
  });

  await t.test('search only finds public profiles and never yourself', async () => {
    as('Ana');
    const found = await call('/api/friends/search?q=bet');
    assert.equal(found.data.players.length, 1);
    assert.equal(found.data.players[0].handle, 'beto_chess');
    assert.equal(found.data.players[0].relation, 'none');
    assert.equal(JSON.stringify(found.data).includes('@friends.test'), false, 'no email leaks');
    assert.equal((await call('/api/friends/search?q=cleo')).data.players.length, 0, 'private profile is not findable');
    assert.equal((await call('/api/friends/search?q=ana')).data.players.length, 0, 'not yourself');
    assert.equal((await call('/api/friends/search?q=a')).data.players.length, 0, 'too short');
  });

  await t.test('request, duplicate, accept and list', async () => {
    as('Ana');
    const sent = await call('/api/friends/requests', { method: 'POST', body: { handle: '@Beto_Chess' } });
    assert.equal(sent.status, 201);
    assert.equal(sent.data.status, 'pending');
    const dup = await call('/api/friends/requests', { method: 'POST', body: { handle: 'beto_chess' } });
    assert.equal(dup.data.error.code, 'request_exists');
    const self = await call('/api/friends/requests', { method: 'POST', body: { handle: 'ana_chess' } });
    assert.equal(self.status, 404);
    const hidden = await call('/api/friends/requests', { method: 'POST', body: { handle: 'cleo_hidden' } });
    const missing = await call('/api/friends/requests', { method: 'POST', body: { handle: 'nobody_here' } });
    assert.deepEqual(hidden.data, missing.data, 'private and missing look identical');
    assert.equal((await call('/api/friends')).data.outgoing.length, 1);

    as('Beto');
    const mine = await call('/api/friends');
    assert.equal(mine.data.incoming.length, 1);
    assert.equal(mine.data.incoming[0].user.displayName, 'Ana');
    const requestId = mine.data.incoming[0].id as string;
    as('Ana');
    assert.equal((await call(`/api/friends/${requestId}/accept`, { method: 'POST' })).status, 404, 'the requester cannot accept their own request');
    as('Beto');
    assert.equal((await call(`/api/friends/${requestId}/accept`, { method: 'POST' })).status, 200);
    const after = await call('/api/friends');
    assert.equal(after.data.friends.length, 1);
    assert.equal(after.data.incoming.length, 0);
    const again = await call('/api/friends/requests', { method: 'POST', body: { handle: 'ana_chess' } });
    assert.equal(again.data.error.code, 'already_friends');
    assert.equal((await call('/api/friends/search?q=ana')).data.players[0].relation, 'friend');
  });

  await t.test('friends ranking includes me and my friends only', async () => {
    as('Ana');
    const board = await call('/api/friends/leaderboard?category=xp');
    assert.equal(board.data.category, 'xp');
    assert.deepEqual(board.data.players.map((p: { displayName: string }) => p.displayName).sort(), ['Ana', 'Beto']);
    assert.equal(board.data.players.filter((p: { me: boolean }) => p.me).length, 1);
  });

  await t.test('asking back accepts, unfriending removes for both', async () => {
    as('Cleo');
    await call('/api/account/profile', { method: 'PATCH', body: { profileVisibility: 'public' } });
    as('Ana');
    await call('/api/friends/requests', { method: 'POST', body: { handle: 'cleo_hidden' } });
    as('Cleo');
    const mutual = await call('/api/friends/requests', { method: 'POST', body: { handle: 'ana_chess' } });
    assert.equal(mutual.data.status, 'accepted', 'a crossed request becomes a friendship');

    const friends = (await call('/api/friends')).data.friends as { id: string }[];
    assert.equal((await call(`/api/friends/${friends[0].id}`, { method: 'DELETE' })).status, 204);
    as('Ana');
    assert.equal((await call('/api/friends')).data.friends.length, 1, 'only Beto is left');
  });

  await t.test('blocking hides the blocker and survives a new request', async () => {
    as('Beto');
    const row = (await call('/api/friends')).data.friends[0] as { id: string };
    assert.equal((await call(`/api/friends/${row.id}/block`, { method: 'POST' })).status, 200);
    assert.equal((await call('/api/friends')).data.blocked.length, 1);

    as('Ana');
    const state = (await call('/api/friends')).data;
    assert.equal(state.friends.length, 0);
    assert.equal(state.blocked.length, 0, 'the blocked player is not told');
    assert.equal((await call('/api/friends/search?q=beto')).data.players.length, 0);
    const retry = await call('/api/friends/requests', { method: 'POST', body: { handle: 'beto_chess' } });
    assert.equal(retry.data.error.code, 'user_not_found');

    as('Beto');
    const blockedId = ((await call('/api/friends')).data.blocked[0] as { id: string }).id;
    as('Ana');
    assert.equal((await call(`/api/friends/${blockedId}`, { method: 'DELETE' })).status, 404, 'only the blocker can lift it');
    as('Beto');
    assert.equal((await call(`/api/friends/${blockedId}`, { method: 'DELETE' })).status, 204);
    as('Ana');
    assert.equal((await call('/api/friends/requests', { method: 'POST', body: { handle: 'beto_chess' } })).status, 201);
  });

  cookie = saved;
});

test('rooms: live games with a server-owned clock', async t => {
  const saved = cookie;
  const sessions: Record<string, string> = {};
  const as = (name: string) => {
    cookie = sessions[name];
  };
  for (const name of ['Rita', 'Saul', 'Tomas']) {
    cookie = '';
    await signUpVerified(`${name}@rooms.test`, 'correct-horse', name);
    sessions[name] = cookie;
  }
  const play = async (room: string, who: string, uci: string) => {
    as(who);
    return call(`/api/rooms/${room}/move`, { method: 'POST', body: { uci } });
  };
  const newRoom = async (host: string, guest: string, color = 'w', baseSec = 60) => {
    as(host);
    const made = await call('/api/rooms', { method: 'POST', body: { color, baseSec, incSec: 2 } });
    assert.equal(made.status, 201);
    as(guest);
    const joined = await call(`/api/rooms/${made.data.code}/join`, { method: 'POST' });
    assert.equal(joined.status, 200);
    return made.data.code as string;
  };

  await t.test('create validates the time control and joining starts the game', async () => {
    as('Rita');
    assert.equal((await call('/api/rooms', { method: 'POST', body: { baseSec: 2 } })).status, 400);
    const made = await call('/api/rooms', { method: 'POST', body: { color: 'w', baseSec: 300, incSec: 3 } });
    assert.equal(made.status, 201);
    assert.match(made.data.code, /^[A-Z2-9]{6}$/);
    assert.equal(made.data.status, 'waiting');
    assert.equal(made.data.me, 'w');
    assert.equal(made.data.players.b, null);

    as('Saul');
    const peek = await call(`/api/rooms/${made.data.code.toLowerCase()}`);
    assert.equal(peek.data.me, null, 'a visitor is not seated until they join');
    const joined = await call(`/api/rooms/${made.data.code}/join`, { method: 'POST' });
    assert.equal(joined.data.status, 'active');
    assert.equal(joined.data.me, 'b');
    assert.equal(joined.data.players.w.displayName, 'Rita');
    assert.equal(JSON.stringify(joined.data).includes('@rooms.test'), false, 'no email leaks');

    as('Tomas');
    assert.equal((await call(`/api/rooms/${made.data.code}/join`, { method: 'POST' })).data.error.code, 'room_full');
    assert.equal((await call(`/api/rooms/${made.data.code}/move`, { method: 'POST', body: { uci: 'e2e4' } })).status, 403);
    as('Rita');
    assert.equal((await call(`/api/rooms/${made.data.code}/abort`, { method: 'POST' })).data.status, 'aborted', 'two plies not played yet');
  });

  await t.test('only legal moves in turn are accepted and the final mate ends the game', async () => {
    const room = await newRoom('Rita', 'Saul');
    assert.equal((await play(room, 'Saul', 'e7e5')).data.error.code, 'not_your_turn');
    assert.equal((await play(room, 'Rita', 'e2e5')).data.error.code, 'illegal_move');
    assert.equal((await play(room, 'Rita', 'zzzz')).data.error.code, 'illegal_move');
    as('Rita');
    const stale = await call(`/api/rooms/${room}/move`, { method: 'POST', body: { uci: 'e2e4', ply: 3 } });
    assert.equal(stale.data.error.code, 'out_of_sync');

    const first = await play(room, 'Rita', 'e2e4');
    assert.equal(first.status, 200);
    assert.equal(first.data.moves[0].san, 'e4');
    assert.equal(first.data.turn, 'b');
    assert.equal(first.data.clocks.running, null, 'the clock waits for each side to move once');

    for (const [who, uci] of [['Saul', 'e7e5'], ['Rita', 'f1c4'], ['Saul', 'b8c6'], ['Rita', 'd1h5'], ['Saul', 'g8f6']] as const) {
      assert.equal((await play(room, who, uci)).status, 200);
    }
    const mate = await play(room, 'Rita', 'h5f7');
    assert.equal(mate.data.status, 'finished');
    assert.equal(mate.data.result, '1-0');
    assert.equal(mate.data.reason, 'checkmate');
    assert.equal((await play(room, 'Saul', 'a7a6')).data.error.code, 'not_active');

    as('Saul');
    const games = (await call('/api/account/games?limit=5')).data.games as { mode: string; outcome: string; pgn: string; opponent: string }[];
    const mine = games.find(g => g.mode === 'pvp');
    assert.ok(mine, 'the finished game lands in the player history');
    assert.equal(mine.outcome, 'loss');
    assert.equal(mine.opponent, 'Rita');
    assert.match(mine.pgn, /1\. e4 e5 2\. Bc4 Nc6 3\. Qh5 Nf6 4\. Qxf7#/);
    assert.equal((await call('/api/auth/me')).data.account.losses, 1);
    as('Rita');
    assert.equal((await call('/api/auth/me')).data.account.wins, 1);
  });

  await t.test('resign, draw offers and early abort', async () => {
    const early = await newRoom('Rita', 'Saul');
    as('Saul');
    assert.equal((await call(`/api/rooms/${early}/resign`, { method: 'POST' })).data.status, 'aborted', 'resigning before two plies just cancels');

    const room = await newRoom('Rita', 'Saul', 'b');
    assert.equal((await play(room, 'Saul', 'e2e4')).status, 200, 'the host chose Black, so the guest is White');
    await play(room, 'Rita', 'e7e5');
    as('Saul');
    await call(`/api/rooms/${room}/draw`, { method: 'POST' });
    as('Rita');
    const declined = await call(`/api/rooms/${room}/draw/decline`, { method: 'POST' });
    assert.equal(declined.data.drawOffer, null);
    assert.equal((await call(`/api/rooms/${room}/draw/accept`, { method: 'POST' })).data.error.code, 'no_offer');
    await call(`/api/rooms/${room}/draw`, { method: 'POST' });
    as('Saul');
    const drawn = await call(`/api/rooms/${room}/draw/accept`, { method: 'POST' });
    assert.equal(drawn.data.result, '1/2-1/2');
    assert.equal(drawn.data.reason, 'agreement');

    const second = await newRoom('Rita', 'Saul');
    await play(second, 'Rita', 'e2e4');
    await play(second, 'Saul', 'e7e5');
    as('Rita');
    const resigned = await call(`/api/rooms/${second}/resign`, { method: 'POST' });
    assert.equal(resigned.data.result, '0-1');
    assert.equal(resigned.data.reason, 'resign');
  });

  await t.test('the server clock flags a player who runs out of time', async () => {
    const room = await newRoom('Rita', 'Saul');
    await play(room, 'Rita', 'e2e4');
    await play(room, 'Saul', 'e7e5');
    const running = await play(room, 'Rita', 'g1f3');
    assert.equal(running.data.clocks.running, 'b');
    assert.ok(running.data.clocks.w > 50_000, 'White keeps most of the minute plus the increment');

    const prisma = app.get(PrismaService);
    await prisma.room.update({ where: { code: room }, data: { turnStartedAt: new Date(Date.now() - 120_000) } });
    as('Saul');
    const late = await call(`/api/rooms/${room}/move`, { method: 'POST', body: { uci: 'b8c6' } });
    assert.equal(late.status, 200);
    assert.equal(late.data.status, 'finished');
    assert.equal(late.data.reason, 'timeout');
    assert.equal(late.data.result, '1-0', 'Black flagged, so White wins');
    assert.equal(late.data.moves.length, 3, 'the late move was not played');
  });

  await t.test('players can follow a room live over server-sent events', async () => {
    const room = await newRoom('Rita', 'Saul');
    as('Saul');
    const controller = new AbortController();
    const response = await fetch(`${base}/api/rooms/${room}/events`, { headers: { Cookie: cookie }, signal: controller.signal });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /text\/event-stream/);
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    const nextEvent = async () => {
      let buffer = '';
      for (let i = 0; i < 20; i += 1) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const match = buffer.match(/data: (\{.*\})\n\n/);
        if (match) return JSON.parse(match[1]);
      }
      throw new Error('no event received');
    };
    const first = await nextEvent();
    assert.equal(first.code, room);
    assert.equal(first.me, 'b');
    await play(room, 'Rita', 'd2d4');
    const update = await nextEvent();
    assert.equal(update.moves.length, 1);
    assert.equal(update.turn, 'b');
    controller.abort();
  });

  await t.test('open games are limited per player', async () => {
    as('Tomas');
    for (let i = 0; i < 3; i += 1) assert.equal((await call('/api/rooms', { method: 'POST', body: {} })).status, 201);
    const blocked = await call('/api/rooms', { method: 'POST', body: {} });
    assert.equal(blocked.data.error.code, 'too_many_rooms');
    assert.equal((await call('/api/rooms/mine')).data.rooms.length, 3);
    assert.equal((await call('/api/rooms/NOPE12')).status, 404);
  });

  cookie = saved;
});

test('notifications: friend requests and challenges', async t => {
  const saved = cookie;
  const sessions: Record<string, string> = {};
  const as = (name: string) => {
    cookie = sessions[name];
  };
  for (const [name, handle] of [['Uma', 'uma_notify'], ['Vera', 'vera_notify']] as const) {
    cookie = '';
    await signUpVerified(`${name}@notify.test`, 'correct-horse', name);
    sessions[name] = cookie;
    await call('/api/account/profile', { method: 'PATCH', body: { handle, profileVisibility: 'public' } });
  }

  await t.test('guests have no notifications', async () => {
    cookie = '';
    assert.equal((await call('/api/notifications')).status, 401);
  });

  await t.test('a friend request notifies the other player, and reading is scoped to its owner', async () => {
    as('Uma');
    assert.equal((await call('/api/friends/requests', { method: 'POST', body: { handle: 'vera_notify' } })).status, 201);
    assert.equal((await call('/api/notifications')).data.unread, 0, 'you are not notified about your own request');

    as('Vera');
    const inbox = (await call('/api/notifications')).data;
    assert.equal(inbox.unread, 1);
    assert.equal(inbox.items[0].kind, 'friend_request');
    assert.equal(inbox.items[0].data.fromName, 'Uma');
    assert.equal(inbox.items[0].read, false);
    assert.equal(JSON.stringify(inbox).includes('@notify.test'), false, 'no email leaks');

    as('Uma');
    await call('/api/notifications/read', { method: 'POST', body: { ids: [inbox.items[0].id] } });
    as('Vera');
    assert.equal((await call('/api/notifications')).data.unread, 1, 'another player cannot mark my notifications');
    await call('/api/notifications/read', { method: 'POST', body: {} });
    assert.equal((await call('/api/notifications')).data.unread, 0);
  });

  await t.test('accepting notifies the requester, and only friends can be challenged', async () => {
    as('Vera');
    const incoming = (await call('/api/friends')).data.incoming[0] as { id: string };
    assert.equal((await call(`/api/friends/${incoming.id}/challenge`, { method: 'POST', body: {} })).status, 404, 'a pending request is not a friendship');
    assert.equal((await call(`/api/friends/${incoming.id}/accept`, { method: 'POST' })).status, 200);

    as('Uma');
    const inbox = (await call('/api/notifications')).data;
    assert.equal(inbox.items[0].kind, 'friend_accepted');
    assert.equal(inbox.items[0].data.fromName, 'Vera');
  });

  await t.test('a challenge creates a room, notifies the friend and has a cooldown', async () => {
    as('Uma');
    const friend = (await call('/api/friends')).data.friends[0] as { id: string };
    const room = await call(`/api/friends/${friend.id}/challenge`, { method: 'POST', body: { color: 'w', baseSec: 180, incSec: 2 } });
    assert.equal(room.status, 201);
    assert.equal(room.data.status, 'waiting');
    assert.equal(room.data.timeControl.baseMs, 180_000);

    const again = await call(`/api/friends/${friend.id}/challenge`, { method: 'POST', body: {} });
    assert.equal(again.data.error.code, 'challenge_cooldown');

    as('Vera');
    const inbox = (await call('/api/notifications')).data;
    const challenge = inbox.items.find((item: { kind: string }) => item.kind === 'challenge');
    assert.ok(challenge);
    assert.equal(challenge.data.roomCode, room.data.code);
    assert.equal(challenge.data.fromName, 'Uma');
    assert.equal(challenge.data.baseSec, 180);

    const joined = await call(`/api/rooms/${room.data.code}/join`, { method: 'POST' });
    assert.equal(joined.data.status, 'active');
    assert.equal(joined.data.me, 'b');
  });

  cookie = saved;
});

test('online ratings: Glicko-2 per time-control pool', async t => {
  const saved = cookie;
  const sessions: Record<string, string> = {};
  const as = (name: string) => {
    cookie = sessions[name];
  };
  for (const name of ['Ula', 'Vico']) {
    cookie = '';
    await signUpVerified(`${name}@rating.test`, 'correct-horse', name);
    sessions[name] = cookie;
  }
  const play = async (room: string, who: string, uci: string) => {
    as(who);
    return call(`/api/rooms/${room}/move`, { method: 'POST', body: { uci } });
  };
  const newRoom = async (body: Record<string, unknown>) => {
    as('Ula');
    const made = await call('/api/rooms', { method: 'POST', body: { color: 'w', ...body } });
    assert.equal(made.status, 201);
    as('Vico');
    await call(`/api/rooms/${made.data.code}/join`, { method: 'POST' });
    return made.data.code as string;
  };
  const mate = async (room: string) => {
    for (const [who, uci] of [['Ula', 'e2e4'], ['Vico', 'e7e5'], ['Ula', 'f1c4'], ['Vico', 'b8c6'], ['Ula', 'd1h5'], ['Vico', 'g8f6'], ['Ula', 'h5f7']] as const) {
      await play(room, who, uci);
    }
    as('Ula');
    return (await call(`/api/rooms/${room}`)).data;
  };

  await t.test('a rated win moves both players in opposite directions inside the right pool', async () => {
    const room = await newRoom({ baseSec: 180, incSec: 0 });
    as('Ula');
    const before = (await call(`/api/rooms/${room}`)).data;
    assert.equal(before.rated, true);
    assert.equal(before.pool, 'blitz');
    assert.equal(before.players.w.rating, 1500);
    assert.equal(before.players.w.provisional, true);

    const done = await mate(room);
    assert.equal(done.result, '1-0');
    assert.equal(done.ratingChange.pool, 'blitz');
    const gain = done.ratingChange.w.after - done.ratingChange.w.before;
    const loss = done.ratingChange.b.after - done.ratingChange.b.before;
    assert.ok(gain > 0 && loss < 0, 'winner up, loser down');
    assert.ok(Math.abs(gain + loss) <= 1, 'equal newcomers trade the same points');

    const games = (await call('/api/account/games?limit=5')).data.games as { mode: string; ratingDelta: number }[];
    assert.equal(games.find(g => g.mode === 'pvp')?.ratingDelta, gain);

    const next = (await call(`/api/rooms/${room}`)).data;
    assert.equal(next.players.w.rating, done.ratingChange.w.after);
  });

  await t.test('friendly games and very short games do not move ratings', async () => {
    const friendly = await newRoom({ baseSec: 180, incSec: 0, rated: false });
    const done = await mate(friendly);
    assert.equal(done.rated, false);
    assert.equal(done.ratingChange, null);

    const short = await newRoom({ baseSec: 180, incSec: 0 });
    await play(short, 'Ula', 'e2e4');
    await play(short, 'Vico', 'e7e5');
    as('Ula');
    await call(`/api/rooms/${short}/draw`, { method: 'POST' });
    as('Vico');
    const drawn = await call(`/api/rooms/${short}/draw/accept`, { method: 'POST' });
    assert.equal(drawn.data.status, 'finished');
    assert.equal(drawn.data.ratingChange, null, 'two plies are too few to count');
  });

  await t.test('each pool keeps its own rating and the ranking needs 5 games and consent', async () => {
    const rapid = await newRoom({ baseSec: 600, incSec: 0 });
    const done = await mate(rapid);
    assert.equal(done.ratingChange.pool, 'rapid');
    assert.equal(done.ratingChange.w.before, 1500, 'the blitz win did not touch the rapid rating');

    as('Ula');
    await call('/api/account/profile', { method: 'PATCH', body: { handle: 'ula_rated', profileVisibility: 'public', leaderboardOptIn: true } });
    const profile = await call('/api/public/profiles/ula_rated', { auth: false });
    assert.equal(profile.data.profile.onlineRatings.blitz.games, 1);
    assert.equal(profile.data.profile.onlineRatings.blitz.provisional, true);
    assert.ok(profile.data.profile.onlineRatings.rapid.rating > 1500);

    assert.equal((await call('/api/leaderboard?category=blitz', { auth: false })).data.players.length, 0, 'one game is not enough');
    const prisma = app.get(PrismaService);
    await prisma.rating.updateMany({ where: { pool: 'blitz', user: { handle: 'ula_rated' } }, data: { games: 5 } });
    const board = await call('/api/leaderboard?category=blitz', { auth: false });
    assert.equal(board.data.category, 'blitz');
    assert.equal(board.data.players[0].handle, 'ula_rated');
    assert.ok(board.data.players[0].rating > 1500);
  });

  cookie = saved;
});
