# Roadmap — Chess AI Lab Platform

> Delivered work is real and tested. Deferred work is **designed, not simulated**: nothing in
> the UI claims an online feature that does not exist.

## 1. Delivered

| Phase | Scope | Evidence |
|---|---|---|
| 1 | Audit and target architecture | `PROJECT_AUDIT.md` |
| 2 | Chess core hardening: SAN suffixes, UCI, PGN import/export, FEN validation, redo, load position, listener-safe reset, repetition and insufficient-material fixes | `src/chess/notation.js`, `src/chess/game.js`, engine tests |
| 3 | Academy: 9 levels (0–8), 48 lessons, units, real-board exercises, unlock rules, XP | `src/academy/curriculum.js`, academy panel, validation tests |
| 4 | Gamification: XP curve, levels, daily goal, local-day streaks, missions, achievements, recommendations | `src/platform/gamification.js`, `src/platform/profile.js` |
| 5 | Tactics trainer: 12 validated puzzles, themes, daily puzzle, Elo-style rating, hints, failed review, named bot levels | `src/platform/tactics.js`, `src/ai/botLevels.js` |
| 6 | Game analysis: per-move evals, classifications, accuracy, critical moments, recommendations, replay board; optional Stockfish adapter | `src/analysis/analyzer.js`, `src/analysis/stockfishAdapter.js` |
| 8 | Local content administration: structured editor, validation, drafts, publish/unpublish, version history, restore, export | `src/platform/contentStore.js`, admin panel |
| — | UI platform v1: native design system, grouped navigation, off-canvas mobile drawer, responsive dark/light themes, loading/empty/error states | historical; replaced by the v2 row below |
| — | UI platform v2: React + React Router + HeroUI + Tailwind, feature folders, owned kit, lazy routes, React Aria accessibility | `src/app/*`, `src/features/*`, `src/shared/*`, `docs/UI_EVALUATION.md` §6 |
| — | Tests: engine/AI + platform suites (Node) + 38 Vitest UI checks | `npm test` |

Current honest state: a **full-stack, single-player** chess learning platform with real rules,
real progress, real analysis, accounts, a server-owned economy, a cosmetics shop and a
leaderboard, plus the original AI laboratory. Realtime play between two remote humans is still
designed, not implemented.

### Accounts, economy and shop (delivered in v3)

| Area | What is real |
|---|---|
| Accounts | Email + scrypt password, HttpOnly cookie sessions, display name, avatar, joined date. |
| Wallet | Server-decided XP and coins from lessons, tactics and games; ledger of every movement. |
| Ratings | Elo-style play rating against named bot levels; Elo-style tactics rating. |
| Reputation | 0–100 score recomputed from lessons, solved tactics, finished games and win rate. |
| History | Finished bot games (result, moves, accuracy, PGN, rating delta) stored per account. |
| Shop | Server catalogue of boards, piece sets and avatars; transactional purchase and ownership-checked equip. |
| Leaderboard | Public top 25 by play rating. |
| Progress sync | Lesson completions and every exercise answer stored per account; sign-in merges both directions without re-paying rewards. |
| Guest mode | Everything local keeps working; server calls are skipped until sign-in. |
| Tests | `apps/api/test/api.test.ts` over real HTTP with isolated PostgreSQL schemas. |

## 2. Explicit non-goals / still missing

These cannot be done correctly without more infrastructure, so they are not faked:

- Online multiplayer and matchmaking between remote humans.
- Server-authoritative clocks and live move validation.
- Online ratings against humans (Glicko-2), seasons and anti-cheat.
- OAuth/social login, email verification, password reset and account deletion.
- Multi-author content roles, audit logs and server-side publishing.
- Server-side validation of lesson/puzzle ids against authored content (rewards are bounded by daily caps for now).

## 3. Phase 7b — Realtime multiplayer design (not implemented)

### 3.1 Stack

- **NestJS 11 + TypeScript** (the current API); the module boundaries below are the same
  feature-module split already used by `apps/api`.
- **PostgreSQL** for users, games, ratings, content and audit records.
- **WebSocket** gateway for live games; **REST** for auth, profile and content.
- **Redis** for presence, matchmaking queues and short-lived game state.
- The existing static client remains the front end; it gains an API client and a WebSocket
  transport. The chess engine stays the single rules implementation, but the server re-runs
  every submitted move against it.

### 3.2 Data model sketch

```
users            id, email, password_hash, display_name, avatar, created_at, status
profiles         user_id, xp, settings_json, updated_at
games            id, white_id, black_id, mode, status, result, pgn, started_at, ended_at
game_moves       game_id, ply, uci, san, fen_after, clock_ms, created_at
ratings          user_id, pool, rating, rd, volatility, games, updated_at
puzzles          id, fen, solution_json, rating, themes, license, source
puzzle_attempts  user_id, puzzle_id, solved, time_ms, hints_used, created_at
content_items    id, owner_id, status, data_json, published_at
content_versions id, item_id, version, data_json, created_at
audit_log        id, actor_id, action, target, metadata_json, created_at
```

### 3.3 Auth and authorization

- Argon2id password hashes, short-lived access tokens, rotating refresh tokens.
- Server-side sessions; no secrets in the client.
- Role model: `learner`, `author`, `admin`.
- Every content mutation is authorized server-side and written to `audit_log`.
- Rate limits per IP and per account on auth, PGN import, analysis and move submission.

### 3.4 Authoritative game loop

1. Client sends `join` with a game id; server verifies participation.
2. Server owns the clock. A move message contains `{ gameId, uci, clientPly }`.
3. Server rejects the move unless `clientPly` matches, the move is legal in its own engine
   state, and the clock has not expired.
4. Server persists the move, broadcasts `move` to both players and updates clocks.
5. Disconnects are resolved by the server clock, not by the client.
6. Finished games are stored as PGN plus move rows; analysis can run offline.

This removes the client as a source of truth for clocks, legality and results.

### 3.5 Ratings

- **Glicko-2** per pool (bullet/blitz/rapid or a single pool initially).
- Provisional periods for new accounts; rating deviation decreases with games played.
- Leaderboards are server queries over `ratings`, with pagination and season filters.
- The current local tactics rating stays local-only and is clearly labelled as such; it does
  not become an online rating.

### 3.6 Security baseline

- HTTPS only, HSTS, strict CSP (no inline scripts), `X-Content-Type-Options`, frame denial.
- Validate and cap every payload (PGN, FEN, JSON, display names).
- Parameterized SQL only; no string-built queries.
- Structured logs with request ids; alerting on auth failures and move-rejection spikes.
- Backups and a documented restore procedure.

## 4. Phase 9 — Production readiness

- **E2E tests** with Playwright against the real client and the backend (sign-up, play, clock,
  rating change, content publish, authorization denial).
- **Load tests** for the WebSocket gateway and matchmaking.
- **Observability**: metrics, traces and dashboards for game completion, move rejection,
  latency and error budgets.
- **Deployment**: containerized service, managed Postgres, CDN for the static client,
  migrations in CI.
- **Privacy**: data export/delete, retention policy for games and logs.
- **Accessibility audit** with keyboard-only and screen-reader passes on every section.

## 5. Near-term local improvements (no backend required)

These are safe, incremental and keep the current architecture:

1. Expand the tactics bank and add spaced-repetition scheduling (still local).
2. Add more curriculum exercises and a lesson search/filter in the academy path.
3. Add analysis replay controls (first/previous/next/last) and a PGN move list that scrolls
   with the board.
4. Keyboard board navigation and accessible square names are delivered; next is a full
   screen-reader and WCAG audit across every panel.
5. Add a content import/export round-trip test across two profiles.
6. Add a small visual regression pass once a browser is available in CI.

## 6. Acceptance criteria for Phase 7

- Two authenticated users can complete a game from separate browsers with server-owned clocks.
- Illegal, out-of-turn, stale-ply and post-timeout moves are rejected and logged.
- Ratings update once per finished game and are visible on a paginated leaderboard.
- An author can publish content; a learner cannot; an admin can revoke a publication. All
  three actions appear in the audit log.
- No client-side feature claims an online capability that the server does not enforce.
