# Architecture — Chess AI Lab Platform

> Status: current implementation (v2: React + HeroUI + React Router). See `ROADMAP.md`
> for deferred backend work.

## 1. Shape of the system

Chess AI Lab is a **Vite + React 19 single-page application** with client-side routing
(React Router) and a HeroUI v3 + Tailwind CSS v4 interface. There is no server: all
progress lives in `localStorage`. `src/main.jsx` mounts the router; `src/app/App.jsx`
is the composition root (providers + route table); `src/lab.js` still owns the
long-lived domain singletons (game, agent, trainer, profile, content store).

```
index.html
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

Run everything with `npm test` (engine + platform + 54 UI checks).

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
