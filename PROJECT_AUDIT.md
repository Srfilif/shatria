# PROJECT_AUDIT — Chess AI Lab → Chess AI Lab Platform

> Audit date: 2026-11-16
> Scope: every file in the repository (`index.html`, `src/**`, `test/**`, `package.json`, `README.md`).
> Method: static inspection of all modules + execution of the existing test suite (`npm test`, 25/25 passing)
> and manual reasoning about the game-state transitions.

> **Post-audit implementation status.** The audit below is preserved as the decision record.
> Phases 1–6 and 8 were implemented and are now covered by the monolithic test suite; v3 moved
> the client to `apps/web` and added `apps/api` (accounts, sessions, wallet, ratings,
> reputation, game history, shop inventory, leaderboard). Those server features are covered by
> an HTTP integration suite with isolated PostgreSQL schemas. v4 migrated that backend to
> NestJS 11 + Prisma on PostgreSQL without changing the HTTP contract; the "do not migrate to NestJS"
> recommendation in §1 is therefore superseded. Realtime online multiplayer,
> server-authoritative clocks and matchmaking remain deliberately deferred and are designed in
> `docs/ROADMAP.md`. Current architecture is documented in `docs/ARCHITECTURE.md`.

---

## 1. Executive summary

The project is **not a generic chess demo**. It is a working, dependency-free educational
laboratory whose real asset is a hand-written chess engine plus a from-scratch neural network
and TD-learning agent. That identity is valuable and must be preserved.

What exists today is an **AI laboratory with a chess board**, not yet a chess-learning
platform. The chess engine is functional but has correctness gaps (SAN without check/mate
suffixes, incomplete PGN support, a repetition-history bug, an unimplemented feature flag).
There is no academy, no tactical trainer, no progress system, no game analysis, no profile,
no content administration and no multiplayer/back end.

Recommended direction: **evolve the existing vanilla ES6 modular monolith**, harden the chess
core, and build the learning platform on top of it. Do not migrate to React/NestJS/PostgreSQL
in this phase: the current zero-build architecture is a deliberate educational asset, and a
rewrite would discard a working engine and tests. The target architecture keeps the same
module boundaries and adds a backend only when real online multiplayer is implemented.

---

## 2. Current stack

| Layer | Technology | Notes |
|---|---|---|
| Language | JavaScript ES2022 (ES modules) | No TypeScript, no transpiler, no bundler |
| UI | Hand-written DOM (`createElement` helpers) | No framework; one render function per panel |
| Styling | Single `src/styles.css` with CSS custom properties | Dark/light themes via `[data-theme]` |
| Chess rules | Hand-written engine (`src/chess`) | Board array, pseudo-legal generation, legality filter |
| AI | Hand-written MLP, TD learning, minimax + alpha-beta | No ML libraries, no external engine |
| Persistence | `localStorage` (`chess-ai-lab.*` keys) | Model, metrics, settings, 20 last games |
| Backend | None | Static hosting only |
| Tests | Node `node:assert` script (`test/smoke.test.mjs`) | 25 checks, engine + AI + mini training run |
| Tooling | `npx serve` | No dev server, no build, no linter |

---

## 3. Actual architecture

```
index.html
  └── src/main.js                      (composition root + singletons + router)
        ├── chess/                     (rules & state — no AI, no DOM)
        │   ├── board.js               FEN parse/serialize, indices, feature encoding
        │   ├── moves.js               pseudo-legal generation + base SAN
        │   ├── rules.js               legality, check/mate/draws, apply move
        │   └── game.js                controller: history, undo, events
        ├── ai/                        (decision making — no rules, no DOM)
        │   ├── neuralNetwork.js       hand-written MLP (forward/backprop)
        │   ├── agent.js               RL value agent (ε-greedy + TD)
        │   ├── randomAgent.js
        │   ├── heuristicAgent.js
        │   ├── minimaxAgent.js        negamax + alpha-beta + quiescence
        │   ├── replayMemory.js
        │   └── rewardSystem.js
        ├── training/                  self-play loop, metrics, A/B experiments
        ├── visualization/             board renderer, arrows, network SVG, charts
        ├── ui/
        │   ├── navigation.js          flat sidebar + theme toggle
        │   ├── controls.js            DOM helpers
        │   └── panels/*.js            10 section renderers
        ├── data/lessons.js            16 AI/ML lessons (not chess lessons)
        └── storage/storage.js         localStorage wrapper + model import/export
```

Layer rule currently respected: `chess` knows nothing about AI; `ai` knows nothing about
the DOM; panels wire everything. This is a good foundation.

---

## 4. Existing functionality (verified)

| Area | Status | Reality check |
|---|---|---|
| Legal move generation | ✅ Working | 20 moves at start, castling, en passant, promotion |
| Check / checkmate / stalemate | ✅ Working | Verified with test positions |
| Draw detection | ⚠️ Partial | 50-move, threefold, basic insufficient material |
| FEN parse/serialize | ✅ Working | Round-trip tested |
| SAN | ⚠️ Partial | No `+` / `#` suffix; disambiguation uses pseudo-legal moves |
| PGN | ❌ Missing | No import/export, no parser |
| UCI notation | ❌ Missing | — |
| Undo | ⚠️ Buggy | `reset()` drops all event listeners (see §6) |
| Redo | ❌ Missing | — |
| Load position / FEN input | ❌ Missing | — |
| Board | ✅ Good | Click + drag, flip, coordinates, highlights, legal targets |
| PvP | ✅ Working | Local hot-seat |
| PvB | ✅ Working | Random / heuristic / minimax / RL / NN |
| Bot difficulty | ⚠️ Weak | Raw depth slider; no named levels, no rated strength |
| AI Thinking Mode | ✅ Real | Candidate moves and values come from the actual agent |
| Training center | ✅ Real | Self-play, pause/resume, metrics, persistence |
| Neural network visualizer | ✅ Real | Live activations and weights |
| A/B experiments | ✅ Real | Persisted results |
| Agent arena | ✅ Real | Real matches and ranking |
| AI lessons | ✅ Real | 16 lessons about AI/ML (Spanish content) |
| Chess academy | ❌ Missing | No chess curriculum |
| Tactics trainer | ❌ Missing | No puzzles, no tactic rating |
| Game analysis | ❌ Missing | No evaluation/classification of played moves |
| User profile / progress | ❌ Missing | Only a 20-game log with no aggregation |
| Gamification | ❌ Missing | No XP, levels, streaks, missions, achievements |
| Dashboard continuity | ⚠️ Weak | Shows lab metrics, not learner progress |
| Admin / content management | ❌ Missing | Content is hard-coded |
| Online multiplayer | ❌ Missing | No server, no WebSockets, no rating |
| Auth / users | ❌ Missing | Single implicit local user |
| Accessibility | ⚠️ Weak | Emoji-only nav labels, no focus-visible styles, no ARIA on board |

---

## 5. Reusable assets (keep and extend)

1. `chess/board.js` — indices, FEN, feature encoding. Keep.
2. `chess/moves.js` + `rules.js` — sound legality model. Extend, do not replace.
3. `chess/game.js` — event API used by every panel. Extend with PGN/FEN/redo.
4. `ai/minimaxAgent.js` — real search with root scores; reuse as the **local analysis engine**
   until a Stockfish adapter is enabled.
5. `visualization/boardVisualizer.js` — good interaction model; reuse in academy, tactics,
   replay and analysis.
6. `ui/controls.js` — keep the DOM helper style; do not introduce a framework for the same job.
7. `training/*`, `ai/*`, `data/lessons.js` — untouched educational identity.
8. Test harness — readable and dependency-free; extend with platform tests.

---

## 6. Problems found

### 6.1 Chess correctness

| ID | Severity | Problem | Impact |
|---|---|---|---|
| C1 | High | `reset()` clears all event listeners | After "Restart", move/status listeners are gone: history and bot scheduling can desync |
| C2 | High | SAN omits `+` and `#` | PGN export is invalid; lessons and history show incomplete notation |
| C3 | High | No PGN parser/exporter | Cannot import, save or analyze real games |
| C4 | Medium | Repetition history does not include the initial position | Threefold detection can miss a repetition |
| C5 | Medium | `moveToSan` disambiguates using pseudo-legal moves | A pinned piece can force an unnecessary disambiguator |
| C6 | Medium | Insufficient-material rule only handles bare kings and one minor | K+B vs K+B same colour and some dead positions are not detected |
| C7 | Medium | No FEN validation in `parseFen` | Invalid FEN silently creates corrupt states |
| C8 | Low | `getGameStatus` recomputes legal moves twice | Avoidable cost in UI and search |
| C9 | Low | `positionFeatures.attacked` is never computed (always 0) | The UI claims a feature that is not real |
| C10 | Low | FEN en-passant square is emitted even when no capture is legal | Legal per spec, but noisy for repetition keys |

### 6.2 UI / UX

| ID | Severity | Problem |
|---|---|---|
| U1 | High | "Restart" bug (C1) makes the board and move list drift apart |
| U2 | High | No mobile navigation: 240 px fixed sidebar, 10 items |
| U3 | Medium | No empty/loading/error states for new content areas |
| U4 | Medium | Flat navigation mixes learning, playing and AI-lab research |
| U5 | Medium | No keyboard/focus support on the board |
| U6 | Low | Mixed English UI / Spanish lesson content |

### 6.3 Architecture / product

| ID | Severity | Problem |
|---|---|---|
| A1 | High | No domain model for learners, progress or content |
| A2 | High | All content is hard-coded in JS; no authoring workflow |
| A3 | High | No separation between "training assistance" and "competitive play" (no competitive mode exists yet) |
| A4 | Medium | Persistence is a flat set of unrelated keys; no schema version/migration |
| A5 | Medium | No content licensing metadata (needed as soon as puzzles are added) |
| A6 | Medium | No structured logging/error boundary beyond a `try/catch` in the router |
| A7 | Low | `window.lab` debug handle is useful in development, but should not be the only diagnostics path |

### 6.4 Security

The current app is static and single-user, so the attack surface is small. Still missing for
the platform phase: authentication, authorization, server-authoritative games, rate limiting,
input validation on imported PGN/JSON, audit logging, and CSP headers. PGN/FEN/JSON import
must be validated (a malicious PGN can be enormous or contain non-finite values).

---

## 7. Functional gaps vs. the requested platform

- Academy levels 0–8, lessons, exercises, unlock rules, evaluations.
- Gamification: XP, levels, streaks, missions, achievements, rewards.
- Tactical trainer: daily puzzle, themes, rating, hints, failed-puzzle review.
- Play vs rated bot levels with coherent difficulty.
- Game analysis: per-move evaluation, classification, pedagogical summary.
- Profile/dashboard with real statistics and recommendations.
- Administration of content with versioning.
- Online multiplayer, server clocks, matchmaking, Glicko-2/ELO, anti-cheat.
- Stockfish integration and explicit separation from competitive play.

---

## 8. Target architecture (progressive, no rewrite)

```
src/
  chess/            hardened rules + notation.js (SAN/UCI/PGN/FEN validation)
  academy/          curriculum data model (levels → units → lessons → steps)
  platform/         profile store, gamification, tactics bank, content store
  analysis/         local analyser (minimax) + optional Stockfish adapter
  ai/               existing agents + botLevels.js (named, rated opponents)
  ui/panels/        academy, tactics, analysis, profile, admin + existing panels
  ui/               navigation groups, shared components
  styles.css        existing identity
  platform.css      new platform components (academy path, cards, tables)
test/
  smoke.test.mjs    existing engine/AI suite (kept)
  platform.test.mjs new: notation, PGN, curriculum validation, profile, analyser
server/             PHASE 7 ONLY: Node + WebSocket authoritative game server
```

Key decisions:

1. **Keep the vanilla modular monolith** for the learning platform. Justification: zero-build
   educational value, working engine/tests, no deployment complexity. TypeScript/NestJS would
   add value only with a real backend and team; it is deferred, not rejected.
2. **One source of truth for rules** remains `src/chess`. Every new module consumes it.
3. **Content is data, not code paths.** Curriculum and puzzles are plain objects with IDs,
   validated by tests (FEN valid, solution legal, mate claims true).
4. **Progress is a real persisted domain model**, not UI counters.
5. **Analysis is honest.** The bundled analyser is our minimax search, labelled as such.
   Stockfish is an optional adapter; it is not claimed to be running when it is not.
6. **Multiplayer is a backend phase.** No fake "online" UI, no simulated opponents.

---

## 9. Implementation plan by phases

| Phase | Scope | Status after this iteration |
|---|---|---|
| 1 | Audit + target architecture + plan | ✅ this document |
| 2 | Chess core: SAN with suffixes, UCI, PGN import/export, FEN validation, redo, load position, repetition/insufficient-material fixes | ✅ implemented + tested |
| 3 | Academy: 9 levels, units, lessons, interactive board exercises, unlock rules, XP | ✅ implemented + validated |
| 4 | Gamification: profile, XP/levels, streak, daily goal, missions, achievements | ✅ implemented + tested |
| 5 | Training: tactics trainer with rated puzzles, hints, failed review; named bot levels | ✅ implemented + validated |
| 6 | Analysis: per-move evaluation, classification, accuracy, pedagogical summary, replay UI; optional Stockfish adapter | ✅ implemented + tested (local engine) |
| 7 | Multiplayer: authoritative Node/WebSocket server, matchmaking, Glicko-2, clocks, anti-cheat | ⏳ designed, not implemented (requires back end) |
| 8 | Administration: local content authoring, validation, publish/unpublish, version history | ✅ local workspace implemented; server auth pending |
| 9 | Production: security headers, rate limits, E2E (Playwright), deployment, observability | ⏳ partial (validation + tests; no deployment target) |

### Acceptance criteria for the next phase

- All existing 25 tests keep passing.
- New tests validate every academy exercise and every tactic solution against the engine.
- A learner can complete Level 0 → Level 1 lessons, earn XP, keep a streak and see it after a reload.
- A player can solve a tactic and see the rating change persist.
- A PGN can be pasted, analysed move by move, classified and replayed.
- No button without behaviour, no mock data presented as real.

---

## 10. Risks

| Risk | Mitigation |
|---|---|
| Content quality/volume | Validate every position with the engine in tests; keep lessons short and specific |
| Analysis performance in the browser | Depth 2 default, explicit depth selector, async progress, optional Stockfish |
| localStorage limits (~5 MB) | Store only summaries/history caps; export/import JSON; backend later |
| Perceived "fake" AI | Label the local analyser and the optional Stockfish adapter explicitly |
| Multiplayer scope | Keep it out of the static client; implement after server design |
| Mixed languages | Content remains Spanish (as existing lessons); UI labels stay English for consistency; localization is a future cross-cutting task |
