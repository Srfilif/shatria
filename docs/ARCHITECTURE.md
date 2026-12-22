# Architecture — Chess AI Lab Platform

> Status: current implementation (v3: pnpm workspace with `apps/web` + `apps/api`).
> `ROADMAP.md` tracks the realtime multiplayer work that is still deferred.

## 1. Shape of the system

Chess AI Lab is a **pnpm workspace**. `apps/web` is a Vite + React 19 single-page
application with client-side routing (React Router) and a HeroUI v3 + Tailwind CSS v4
interface. `apps/api` is a NestJS 11 + Prisma service on PostgreSQL that owns accounts,
sessions, the wallet, ratings, reputation, finished games and the shop inventory.

What stays where is deliberate: the chess engine, agents, academy, tactics and the local
learner profile remain framework-free ES modules in the client, so they work offline and in
plain Node tests. The server owns anything that must not be forgeable (money, ownership,
ratings, account identity). A guest can use the entire learning platform; the account adds
the server-side layer.

```
apps/web/index.html
  └── src/main.jsx                 React entry (router + styles)
        └── src/app/               composition root: App, routes, layout, providers
              ├── src/features/    one folder per section (pages + hooks + components)
              ├── src/shared/      design-system kit (HeroUI adapters), hooks, lib
              ├── src/lab.js       domain container (framework-free singletons)
              ├── src/chess/       rules and notation (no AI, no DOM)
              ├── src/ai/          agents and search (no rules, no DOM)
              ├── src/training/    self-play, metrics, experiments
              ├── src/academy/     chess curriculum data
              ├── src/platform/    learner profile, gamification, tactics, content
              ├── src/analysis/    local game analysis + optional Stockfish adapter
              ├── src/visualization/ board renderer, network view, canvas charts
              └── src/storage/     lab persistence and model export/import

apps/api/
  ├── prisma/schema.prisma         data model mapped onto snake_case tables/columns
  ├── src/main.ts                  server entry + .env loading
  ├── src/bootstrap.ts             Nest app: /api prefix, pipes, filter, static web build
  ├── src/app.module.ts            feature module composition
  ├── src/prisma/                  PrismaService + legacy progress migration
  ├── src/auth/                    Argon2id, tokens, sessions, TOTP, guards, DTOs
  ├── src/mail/                    SMTP/log transport and email templates
  ├── src/account/                 profile, history, ledger, leaderboard
  ├── src/progress/                lessons, exercises, tactics, games, import
  ├── src/shop/                    catalogue, purchase, equip
  └── src/domain/                  catalogue + economy rules
```

Dependency rule: **layers only depend downwards**. The chess engine knows nothing about AI
or React; the AI knows nothing about React; features consume the domain through
`useLab()`/`useFeedback()` ports and the shared kit — never through direct imports of
concrete UI libraries. This is what keeps the domain testable in plain Node and the UI
replaceable without touching the engine, the academy, tactics or storage.

SOLID mapping: one component/hook per file with a single responsibility (SRP); kit
components open for extension via props and variants (OCP); features depend on the
`useLab`/`useFeedback` abstractions rather than the lab singleton or HeroUI directly
(DIP); hooks expose minimal interfaces (`record`/`reveal`/`done` for lesson steps) so
consumers never depend on methods they do not use (ISP).

## 2. Modules

Unless noted, paths are under `apps/web/src`.

| Path | Responsibility |
|---|---|
| `chess/board.js` | Board representation, FEN parse/serialize/validate, indices, feature encoding, material. |
| `chess/moves.js` | Pseudo-legal move generation, move application, base SAN. |
| `chess/rules.js` | Legality filter, check/mate/stalemate, repetition, 50-move, insufficient material, game status. |
| `chess/notation.js` | Full SAN (disambiguation + `+`/`#`), UCI, PGN import/export, position and line validation. |
| `chess/game.js` | Stateful controller: history, undo/redo, listeners, FEN and PGN loading, status. |
| `ai/neuralNetwork.js` | Hand-written MLP: forward pass, backprop, gradient descent, JSON round-trip. |
| `ai/agent.js` | RL value agent: ε-greedy, TD targets, replay memory integration, explanations. |
| `ai/randomAgent.js`, `heuristicAgent.js` | Baselines used in the lab and arena. |
| `ai/minimaxAgent.js` | Negamax + alpha-beta + quiescence + move ordering; exposes root scores. |
| `ai/botLevels.js` | Six named, seeded bot levels; deterministic move choice with intentional strength gaps. |
| `training/*` | Self-play loop, metric accumulator, A/B experiments. |
| `academy/curriculum.js` | 9 levels → units → lessons → steps. Plain data, validated by tests. |
| `platform/gamification.js` | XP curve, level info, unlock rules, missions, achievements, recommendation logic. |
| `platform/profile.js` | Persisted learner profile with schema migration and injectable storage/clock. |
| `platform/tactics.js` | Puzzle bank, themes, daily selection, rating-aware puzzle selection, trainer facade. |
| `platform/contentStore.js` | Admin-authored lesson drafts, validation, publish/unpublish, versions, restore. |
| `analysis/analyzer.js` | Per-move search evaluation, classification, accuracy, key moments, recommendations. |
| `analysis/stockfishAdapter.js` | Optional adapter; inactive unless a real engine is provided by the host. |
| `lab.js` | Domain container: game, agent, trainer, profile, content store; injected navigation/refresh callbacks. |
| `app/App.jsx`, `app/routes.jsx` | Providers + lazy route table; section ids, URLs and nav groups in one place. |
| `app/AppLayout.jsx` | Shell: sidebar, mobile HeroUI drawer, breadcrumb, theme toggle, toast region, error boundary. |
| `app/providers/*` | `useLab()` (lab singleton bridge) and `useFeedback()` (HeroUI toasts + promise dialogs). |
| `features/*` | One folder per section: page components, feature hooks (e.g. `usePlayGame`), sub-views. |
| `shared/ui/*` | Design-system kit over HeroUI: buttons, cards, fields, feedback, tables, lists, layout. |
| `shared/i18n/*` | Owned EN/ES dictionaries, translator (keys, interpolation, `Intl.PluralRules`), locale provider + `useI18n`, content overrides. |
| `shared/hooks/*` | Board/chart/game bridges, timers, media queries, theme, session logs. |
| `shared/lib/*` | Pure formatters, file helpers, guarded storage access. |
| `visualization/exerciseBoard.js` | Single-position board wrapper used by academy, tactics and analysis replay. |
| `storage/storage.js` | Original lab keys, model export/import. |

## 3. Domain models

### 3.1 Curriculum

```js
LEVELS = [
  {
    id: 0, title, subtitle, icon,
    units: [
      {
        title, description,
        lessons: [
          {
            id, title, summary, xp, objectives: [],
            steps: [
              { type: 'read', title, text, board?: { fen, caption } },
              { type: 'multiple-choice', question, options, answer, explanation },
              { type: 'true-false', statement, answer, explanation },
              { type: 'square', question, answer, explanation },
              { type: 'board-move', fen, prompt, solution: [uci], accepted?: [uci], hint, explanation },
              { type: 'order', question, items, explanation },
              { type: 'explore-piece', fen, prompt, solution, explanation },
            ],
          },
        ],
      },
    ],
  },
]
```

Rules: lesson and level IDs are unique; every FEN is valid; every solution move is legal in
its position; mate claims are verified; ordering steps have a defined correct order. All of
this is enforced by `test/platform.test.mjs`, so content cannot silently rot.

### 3.2 Learner profile

One object, one key (`chess-platform.profile.v1`), schema version in `version`:

```
user            name, avatar, joinedAt
xp              number
streak          current, best, lastActive (local calendar date)
daily           date, xp, lessons, tactics, tacticAttempts, games, exercises, missionsClaimed
lessons         { [lessonId]: { completedAt, attempts, bestScore, levelId } }
exercises       { [lessonId:step]: { attempts, correct, firstCorrect, lastAt } }
tactics         rating, attempts, solved, streak, bestStreak, failed, solvedIds, history
games           played, wins, losses, draws, byMode, accuracySum, accuracyCount, history, lastPgn
achievements    { [achievementId]: awardedAt }
activity        recent XP events (capped)
settings        dailyGoalXp, reminders, boardSounds
```

The store takes `{ storage, now }` in its constructor, so tests use an in-memory storage and a
fixed clock. Day rollover resets daily counters; streaks use the learner's **local** day, not
UTC. Missing fields are merged from defaults, so adding a field does not break existing
profiles. Import validates the payload; corrupt JSON falls back to a fresh profile.

### 3.3 Puzzles

```js
{ id, title, theme, themeLabel, rating, fen, solution: [uci…], mateIn?, hints: [], explanation }
```

`solution` alternates solver and forced opponent moves. The trainer checks every solver ply on
the real engine and applies opponent replies automatically. The puzzle bank is original
content under CC BY-SA 4.0; no third-party puzzle database is bundled.

### 3.4 Authored content

`ContentStore` keeps `{ version, items: { [id]: { status, lesson, versions, updatedAt } } }`.
Each save snapshots the previous lesson (capped history); publishing validates the whole
lesson first. `withCustomLessons()` merges published lessons into the curriculum **without
mutating** the base data, appending a “Tus lecciones” unit to the level each lesson targets
(level 0 by default).

## 4. Key flows

### Lesson step

```
LessonPlayer (features/academy)
  → step component (lessonSteps.jsx) + useExerciseBoard (real ChessGame + BoardVisualizer)
  → answer / move / click
  → api.done(correct)
      stepDone = true
      results[stepIndex] = { correct, revealed }
      profile.recordExercise(`${lessonId}:${index}`, correct && !revealed)
      feedback + Continue button
  → advance resets per-step state (each step remounts with a fresh key)
```

Wrong answers are recorded as attempts; a later correct answer is recorded as correct, so the
profile reflects what actually happened. Revealing the answer completes the step as a failure
and never awards exercise XP.

### Tactics puzzle

```
PuzzleSession (features/tactics)
  → SessionRun keyed by puzzle: { ply, currentFen, hintsUsed, mistakes, startedAt, ended }
  → onMove: expected = solution[ply]
      correct  → lock board, increment ply, play forced reply after PLY_DELAY, unlock
      wrong    → lock board immediately, highlight, reset after WRONG_RESET_DELAY
      last ply → submit(true)
  → profile.recordTactic(puzzle, { solved, timeMs, hintsUsed })
      Elo-style update (K=32), XP on first solve, failed queue updates
```

Timers are cleaned up on unmount and each puzzle run remounts with a fresh key, so late
callbacks cannot mutate a new session.

### Game analysis

```
PGN text (≤ 200,000 chars)
  → parsePgn → entries with fenBefore/fenAfter/uci/san
  → for each ply (≤ maxPlies):
       MinimaxAgent(depth).scoreMoves(...)
       best move + root scores
       cpLoss = best.score - played.score
       classification = classifyMove(cpLoss, { forced })
       accuracy = exp(-cpLoss / 220)
  → summary: accuracy per colour, counts, critical moments, recommendations
```

The depth is clamped to 1–4. The report labels its engine as
`Chess AI Lab local engine (alpha-beta)`; it never claims Stockfish.

## 5. UI composition

- React Router owns the URL; `routes.jsx` is the single source of truth for section ids,
  paths and nav groups. Pages load lazily, one chunk per section.
- `AppLayout` renders the grouped sidebar on desktop and a HeroUI drawer below 1024 px;
  the header shows the menu button, the breadcrumb and the theme toggle. Route changes
  close the drawer; React Aria owns focus trapping and restoration.
- Game subscriptions and timers are hook-owned (`useGameListener`, `useInterval`,
  `useExerciseBoard`/`useBoardVisualizer`) with automatic cleanup on unmount, so
  listeners never pile up across visits.
- A `PanelErrorBoundary` per route shows an explicit error panel instead of a broken
  screen when one section fails to render.
- Features are page components grouped by section; each owns its local view state and
  calls domain modules through `useLab()`. Cross-cutting UI goes in the shared kit
  (`shared/ui`): page headers, stat cards, progress, tags, forms, tables, toasts,
  confirmation and prompt dialogs — HeroUI components plus Tailwind utilities.
- `ExerciseBoard` is the only board used by learning features; it wraps the same
  `ChessGame`/`BoardVisualizer` as the play section. The AI Thinking Mode pipeline is a
  pure React view over the agent's candidate data.
- Accessibility: board squares are gridcells with accessible names and a roving tabindex
  (arrow keys move focus, Enter/Space activates); navigation uses router links with
  `aria-current`; HeroUI components bring React Aria labelling, focus and keyboard
  behaviour; feedback regions are polite live regions; focus-visible and reduced-motion
  styles are global. A formal WCAG audit is still pending.
- Themes apply the `.dark` class plus `data-theme` on `<html>`; the choice persists
  under `chess-ai-lab.theme`. HeroUI/Tailwind own component styling; `chess.css` keeps
  only the rules the framework-free visualizers need. The UI stack decision is in
  `docs/UI_EVALUATION.md`.

## 6. Testing strategy

| Suite | Environment | Covers |
|---|---|---|
| `test/smoke.test.mjs` | Node, no DOM | Board/FEN, legal moves, special moves, SAN, network learning, agents, minimax, mini self-play. |
| `test/platform.test.mjs` | Node, no DOM | Notation round-trips, PGN, undo/redo, listener regression, curriculum and puzzle validation, gamification, profile persistence, content workflow, analysis, bot levels. |
| `test/app.shell.test.jsx` | Vitest + jsdom + Testing Library | Route metadata, grouped sidebar, breadcrumb, 404, mobile drawer lifecycle, theme persistence, key section interactions, all 15 routes render without the error boundary. |
| `test/features.test.jsx` | Vitest + jsdom + Testing Library | Real PGN analysis run, tactics resign + confirm dialog, PGN prompt, bot auto-move in PvB, training start/stop, a real arena match, admin validation errors. |
| `test/i18n.test.jsx` | Vitest + jsdom + Testing Library | Translator unit tests, EN↔ES key parity, dynamic-key coverage from domain data, content overrides, locale switching + persistence + detection. |

jsdom has no canvas implementation, so `test/setup.js` installs a no-op 2D context, a
`matchMedia` shim, layout API stubs and an in-memory `localStorage` (Node's native stub
has no methods and would shadow jsdom's). Chart data logic is covered without pixels;
canvas panels are smoke-tested for render safety only.

Run everything from the repository root with `pnpm test`: 15 API integration/migration checks, 25 engine/AI checks, 32 platform checks and 55 UI checks.

## 8. Internationalization

`useI18n()` is the only i18n seam: `locale`/`setLocale`, `t(key, vars)` with
`{count}` plurals, and locale-bound `formatDate`/`relativeTime`/`formatPercent`.
Dictionaries live in `src/shared/i18n/locales/`; a parity test fails the suite
if EN and ES key sets drift. The domain stays locale-free: features translate
stable domain ids at the seam (`bots.<id>.name`, `missions.<id>.title`), with
three tiny additive exceptions (`verdictKeyFor`, recommendation `kind`/`count`,
mission `reasonKey`). Short-form content ships per-id overrides
(`content/puzzles.es.js`, `content/lessons.en.js`); the academy curriculum
renders in authored Spanish, historical records (activity, opponents) render
as stored, and technical validation messages stay in English.

## 7. Deliberate constraints

1. **The framework owns only the UI.** React + HeroUI render the interface; the engine,
   agents, curriculum and profile stay framework-free ES modules, directly debuggable in
   the browser and testable in plain Node.
2. **One rules engine.** Lessons, tactics, play and analysis all consume `src/chess`; there is
   no second chess implementation.
3. **Content is data.** Lessons and puzzles are plain objects validated by tests.
4. **Progress is a domain model.** UI counters are never the source of truth.
5. **No simulated backend.** Online multiplayer, accounts, server clocks, ratings and
   leaderboards are not faked; they are designed for Phase 7.

## 9. Backend (apps/api)

Added in v3 as a workspace package and migrated to **NestJS 11 + Prisma** in v4. It is not a
mock: it owns accounts, money and records.

```
browser ──/api (HttpOnly cookie)──► Nest app ──► Prisma ──► PostgreSQL
   ▲                                    │
   └──────── built client ◄─────────────┘  (production only)
```

| Path | Responsibility |
|---|---|
| `api/prisma/schema.prisma` | Models and column mappings; applied with `prisma db push`. Identity tables are documented in `docs/IDENTITY.md`. |
| `api/src/prisma/prisma.service.ts` | Connect/disconnect lifecycle and `DATABASE_URL` validation. |
| `api/src/prisma/legacy-progress.ts` | Folds `lesson_completions` into `lesson_progress` on boot. |
| `api/src/prisma/identity-backfill.ts` | Fills the normalized identity tables on boot (idempotent) and applies the one-time legacy decisions once. See `docs/IDENTITY.md`. |
| `api/src/auth/auth.service.ts` | Registration, login (password + MFA challenge), email verification, verified email change, password reset/change, device sessions with idle and absolute expiry, remote revoke. |
| `api/src/auth/passwords.ts` | Argon2id hashing, legacy scrypt verification with transparent rehash, token hashing, session cookie constants. |
| `api/src/auth/password-policy.ts` | Length rules (10–128), local common-password blocklist, Unicode-safe counting. |
| `api/src/auth/auth-tokens.ts` | Single-use verification/reset/MFA challenge tokens: SHA-256 at rest, TTL, atomic consume. |
| `api/src/auth/mfa.service.ts` | TOTP enrolment, confirmation, disable, recovery codes and login verification. |
| `api/src/auth/totp.ts` | RFC 6238 codes (SHA-1, 6 digits, 30 s) and `otpauth://` URLs, no extra dependency. |
| `api/src/auth/secret-box.ts` | AES-256-GCM envelope for the TOTP secret; recovery-code hashing. |
| `api/src/auth/request-meta.ts` | User agent plus salted SHA-256 of the client address for session metadata. |
| `api/src/mail/mail.service.ts` | Account mail through SMTP, or the development log driver. |
| `api/src/auth/session.guard.ts` | Resolves the cookie into a request auth context or throws 401. `permissions.guard.ts` does the same and adds role and permission checks from `rbac.ts` / `rbac.service.ts`. |
| `api/src/domain/catalogue.ts` | Server-owned shop catalogue, free items, default loadout, starter coins. |
| `api/src/domain/economy.ts` | XP/coin rewards, Elo updates, reputation formula, account serialization. |
| `api/src/auth/auth.controller.ts` | Register, login, MFA login, logout, verify email, resend, forgot/reset and change password, session list/revoke, MFA endpoints. |
| `api/src/account/account.controller.ts` | Profile update, game history, ledger; leaderboard is public. |
| `api/src/progress/progress.controller.ts` | Lesson, exercise, tactic and game events with server-decided rewards. |
| `api/src/shop/shop.controller.ts` | Catalogue, transactional purchase, ownership-checked equip. |
| `api/src/bootstrap.ts` | `/api` prefix, ValidationPipe, 512 kB JSON limit, SPA fallback, error envelope. |

### Session flow

1. `POST /api/auth/register` hashes the password with Argon2id and creates the
   `users`, `accounts`, `loadout`, free-inventory and normalized identity rows
   (`user_profiles`, `user_preferences`, `user_privacy_settings`, `user_emails`) in one
   transaction. The account starts `pending_verification` and no session opens.
2. The API creates a single-use verification token (24 h) and emails the link. Opening
   `POST /api/auth/verify-email` activates the account; then login opens the session.
3. The session token is random; only its SHA-256 hash is stored. The browser receives it in an
   `HttpOnly; SameSite=Lax` cookie (`Secure` when `COOKIE_SECURE=true`).
4. Each request runs through `SessionGuard`, which loads session → user and rejects anonymous
   callers with 401.
5. In development Vite proxies `/api` so the cookie is same-origin; in production Nest serves
   `apps/web/dist` itself.

### Second factor and device sessions

```
POST /api/auth/login ──► password ok ──► MFA on? ── no ──► session cookie
                                      └── yes ─► { mfaRequired, challenge }
POST /api/auth/login/mfa ──► challenge + TOTP/recovery code ──► session cookie
```

The session row stores a public `id`, the user agent and a salted hash of the
address. `GET /api/auth/sessions` lists the devices and `DELETE
/api/auth/sessions/:id` (or `POST /api/auth/sessions/revoke-others`) closes
them; ownership is checked again on the server. The TOTP secret is encrypted
with `MFA_ENCRYPTION_KEY`; recovery codes are SHA-256 hashes and work once.
The matched TOTP step is stored so a code cannot open two sessions.

### Progression flow

```
LessonPlayer.finish ─► local profile.completeLesson   (optimistic, offline-capable)
                    └► POST /api/progress/lesson
                         └─ first completion? (lesson_completions)
                            ├─ yes: 40 XP (score-weighted), 20 coins, lessons_completed++
                            └─ no:   8 XP, 4 coins
                            then: streak, ledger row, reputation, saveAccount
                    ◄─ full account payload → AuthProvider mirrors wallet + inventory
```

Every exercise answer is mirrored with `POST /api/progress/exercise`: attempts and correct
answers accumulate, the first correct answer pays 2 XP once, and the server caps exercise XP per
day. Tactics and games follow the same event pattern; game posts carry a client `gameId`, so
retries are idempotent.

### Progress sync on sign-in

```
AuthProvider.syncLearning()
  → GET  /api/progress              { lessons[], exercises[], totals }
  → profile.mergeRemoteProgress()   max counters, earliest completion, OR firstCorrect
  → localProgressSnapshot(profile) + diffForImport(local, remote)
  → POST /api/progress/import       only entries the server lacks or knows worse about
  → hydrate(account) + merge returned snapshot + lab.refresh()
```

Importing history never re-pays XP or coins: it restores attempts, best scores and completion
dates, and recomputes `lessons_completed` from the stored rows. This is how a second browser
recovers academy unlocks without turning local progress into a coin mint. Guests skip the whole
flow and keep working from the local profile.

### Deliberate constraints

1. **Server owns money.** Prices, rewards, ownership and equipping are server rules; the
   client renders the payload it receives.
2. **Prisma + PostgreSQL, one API process by default.** Data is shared through PostgreSQL, but
   the auth rate limiter is process-local; horizontal scale needs a shared limiter and a
   connection pooler.
3. **Cookie sessions, not storage tokens.** XSS cannot read the session; CSRF is bounded by
   SameSite=Lax plus JSON-only mutating requests.
4. **No fake online play.** The play rating is earned against bots and labelled as such;
   there is no matchmaking UI.
