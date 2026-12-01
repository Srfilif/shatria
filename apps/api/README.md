# @chess-ai-lab/api

NestJS 11 + Prisma service for accounts, sessions, progression, reputation, games and the
cosmetics shop. Data lives in PostgreSQL.

## Run

PostgreSQL 14+ is required. Create a database, copy the example environment and apply the schema:

```bash
createdb chess_ai_lab
cp apps/api/.env.example apps/api/.env   # then edit DATABASE_URL if needed
pnpm db:push
pnpm --filter @chess-ai-lab/api dev
```

```bash
pnpm --filter @chess-ai-lab/api test    # 15 HTTP + migration checks in isolated PG schemas
pnpm db:push                            # apply prisma/schema.prisma
pnpm db:reset                           # drop and recreate all tables (destructive)
```

`dev` and `start` apply the Prisma schema before booting. `pnpm build` compiles `src/` to `dist/`
with `tsc`.

Tests read `TEST_DATABASE_URL`, defaulting to
`postgresql://postgres:postgres@127.0.0.1:5432/chess_ai_lab_test`; each test file creates and drops
its own schema, so the development data is never touched.

In development the web client (Vite, :5173) proxies `/api` here. In production,
`pnpm build` at the repository root produces `apps/web/dist`, which the Nest app serves together
with its routes on a single origin.

Environment (see `.env.example`): `PORT` (4000), `DATABASE_URL` (PostgreSQL), `TEST_DATABASE_URL`
(optional, tests) and `COOKIE_SECURE` (`true` behind HTTPS).

## Structure

```
prisma/schema.prisma   data model, mapped onto the existing snake_case tables
src/main.ts            entry point: loads .env, creates the Nest app, listens
src/bootstrap.ts       /api prefix, ValidationPipe, exception filter, 512 kB JSON, SPA static
src/app.module.ts      imports the feature modules
src/prisma/            PrismaService (connect/disconnect) + legacy progress migration
src/auth/              scrypt passwords, opaque sessions, SessionGuard, rate limit, DTOs
src/account/           profile, game history, ledger, public leaderboard
src/progress/          lessons, exercises, tactics, games, offline import
src/shop/              catalogue, transactional purchase, ownership-checked equip
src/domain/            catalogue and economy rules (the only reward/rating source)
src/common/            coded errors, validation helpers, shared account payload, error filter
test/                  Nest app on an ephemeral port + PostgreSQL migration test
```

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | – | Liveness and catalogue size. |
| POST | `/api/auth/register` | – | Create account + starter wallet (120 coins) and session. |
| POST | `/api/auth/login` | – | Sign in. |
| POST | `/api/auth/logout` | cookie | Destroy the session. |
| GET | `/api/auth/me` | cookie | Current user, account, loadout, inventory, catalogue. |
| PATCH | `/api/account/profile` | cookie | Rename or equip an owned avatar. |
| GET | `/api/account/games?limit=` | cookie | Server game history. |
| GET | `/api/account/ledger?limit=` | cookie | XP/coin movements. |
| GET | `/api/leaderboard` | – | Top 25 by play rating. |
| GET | `/api/progress` | cookie | Lesson and exercise snapshot for the account. |
| POST | `/api/progress/lesson` | cookie | Record a lesson completion (first vs replay rewards). |
| POST | `/api/progress/exercise` | cookie | Record one exercise answer and award 2 XP on the first correct one. |
| POST | `/api/progress/import` | cookie | Merge offline lesson/exercise history without re-paying rewards. |
| POST | `/api/progress/tactic` | cookie | Record a puzzle attempt and update the tactics rating. |
| POST | `/api/progress/game` | cookie | Record a finished bot game; idempotent by `gameId`. |
| GET | `/api/shop` | cookie | Catalogue + account payload. |
| POST | `/api/shop/purchase` | cookie | Buy an item with coins. |
| POST | `/api/shop/equip` | cookie | Equip an owned board, piece set or avatar. |

Every authenticated response returns the same payload shape:

```json
{
  "user": { "id": "", "email": "", "displayName": "", "avatar": "", "role": "learner", "createdAt": "" },
  "account": {
    "xp": 0, "level": 1, "coins": 120, "reputation": 30,
    "rating": 800, "ratingGames": 0, "tacticsRating": 800,
    "lessonsCompleted": 0, "tacticsSolved": 0,
    "gamesPlayed": 0, "wins": 0, "losses": 0, "draws": 0,
    "streak": { "current": 0, "best": 0, "lastActiveDay": null },
    "updatedAt": ""
  },
  "loadout": { "board": "board-classic", "pieces": "pieces-classic", "avatar": "avatar-pawn" },
  "inventory": ["board-classic"],
  "items": []
}
```

Errors keep the same envelope: `{ "error": { "code": "insufficient_coins", "message": "…" } }`.
A global exception filter maps `ApiError` and Nest's built-in exceptions; Prisma failures never
leak their stack to the client.

## Economy rules

Defined in `src/domain/economy.ts`:

| Event | First time | Repeat |
|---|---|---|
| Lesson completed | 40 XP · 20 coins | 8 XP · 4 coins |
| Exercise first correct | 2 XP · 0 coins | 0 XP |
| Tactic solved | 20 XP + puzzle rating bonus · 12 coins | 4 XP · 3 coins |
| Game won | 20 XP · 15 coins | — |
| Game drawn | 12 XP · 8 coins | — |
| Game lost | 8 XP · 4 coins | — |

Play rating is Elo (K=24) against the opponent's rating from `OPPONENT_RATINGS`; the tactics
rating is Elo (K=32, floor 100). Reputation is a 0–100 score derived from finished games,
lessons, solved tactics and win rate. Streaks use the server's UTC day.

First-completion rewards are capped per account per day (30 lessons, 60 tactics, 40 games).
The authored curriculum and puzzle bank live in the web client, so the server cannot yet verify
every id; the cap keeps a fabricated stream of ids from minting unlimited coins. A server-side
content catalogue is the next step for strict validation.

## Data

Prisma models (`prisma/schema.prisma`): `users`, `sessions`, `accounts`, `lesson_progress`,
`exercise_progress`, `tactic_solves`, `games`, `inventory`, `loadout`, `ledger`. Field names are
camelCase in TypeScript and mapped to the existing snake_case columns/tables with `@map`/`@@map`.

On boot, `PrismaService` connects, then folds legacy `lesson_completions` rows into
`lesson_progress` and drops the old table (a no-op when it is absent). Timestamps are native
`timestamptz(3)` columns and are serialised to ISO strings in JSON responses. Apply the schema
with `pnpm db:push`; there is no local database file.

`lesson_progress` keeps attempts, best score and the earliest completion per lesson.
`exercise_progress` keeps attempts, correct answers and the first-correct flag per step key
(`${lessonId}:${stepIndex}`). `POST /api/progress/import` upserts with max/earliest semantics,
so repeated imports are idempotent.
