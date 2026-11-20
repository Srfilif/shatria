# ♟️ Chess AI Lab

**Learn chess, train tactics, play, and then open the hood of the AI.** Chess AI Lab is a
complete browser-based learning platform built on top of a fully legal chess engine, a
from-scratch neural network and a reinforcement-learning agent. No backend, no ML libraries
and no fake data. The interface is React 19 + React Router + HeroUI served by Vite; the
chess engine, agents and learning domain stay framework-free ES modules.

> Priority of this project: **functionality > education > visualization > aesthetics.**

---

## 🚀 Run it locally

```bash
npm install          # once
npm start            # dev server → http://localhost:5173
```

```bash
npm test             # engine + platform suites, then the Vitest UI suite (38 checks)
npm run test:ui      # only the Vitest UI suite (shell, routing, deep feature flows)
npm run build        # production build into dist/
npm run preview      # serve the production build locally
```

Node.js ≥ 18 is required. UI testing uses Vitest + Testing Library + jsdom; the
domain suites run in plain Node with zero dependencies.

---

## 🧭 What you can do

### Learn

| Section | What it does |
|---|---|
| 🏠 **Dashboard** | Today's goal, streak, level progress, recommended next lesson, recommended practice and real activity. |
| 📚 **Academy** | A 9-level path (levels 0–8) with 48 lessons, broken into units and steps. Lessons mix explanations with graded exercises on a real board: find the move, click a square, multiple choice, true/false, ordering. Progress, retries and unlock rules are persisted. |
| 🎯 **Tactics** | 12 original puzzles across themes (back rank, forks, pins, skewers, mate, promotion, en passant…). Daily puzzle chosen deterministically by date, solver rating (Elo-style, K=32), hints, explanations, failed-puzzle review queue. Every solution line is played move by move on the real engine. |
| ♟️ **Play** | PvP hot-seat or PvB against six named bot levels (400–1900) plus the lab agents. Full rules: castling, en passant, promotion, check/mate/stalemate, draws. FEN load, PGN export, undo/redo, board flip, one-click analysis of the finished game. |
| 📈 **Analysis** | Paste or load a PGN, choose depth (1–4), and get per-move evaluations, classifications (forced, precise, excellent, good, inaccuracy, mistake, blunder), accuracy per side, critical moments and concrete recommendations. Replay any position with the board. |
| 👤 **Profile** | Real statistics from the persisted profile: XP/level, streak, tactics rating and history, games and win rate, accuracy, missions, achievements, export/import/reset. |

### AI Lab (the original educational core)

| Section | What it does |
|---|---|
| 🧑‍🏫 **AI Lessons** | 16 interactive lessons about AI, ML, RL, policy, weights, backprop, gradient descent, ε-greedy and overfitting, each with a hands-on demo. |
| 🧠 **AI Lab** | Run all agents on the current position and inspect `State → Action → Reward → Next state` with real encoded features. |
| 📊 **Training** | Start/pause/resume/stop a real self-play RL run, edit hyperparameters and watch metrics. |
| 🧬 **Neural Network** | Click neurons to see activations, biases and weights; explore board encodings. |
| 📉 **Statistics** | Charts fed exclusively by real training metrics. |
| 🧪 **Experiments** | A/B trainings with everything else fixed; results persist. |
| 🏟️ **Agent Arena** | Real agent-vs-agent matches with a persistent ranking. |
| 🫀 **AI vs Brain** | Honest biological-neuron vs artificial-neuron comparison. |
| 🛠️ **Admin** | Local content workspace: create a structured lesson, validate it, save a draft, publish, unpublish, inspect version history and restore a version. Published lessons appear in the academy path. |

---

## ♟️ Chess rules and notation

`src/chess` is the single source of truth for every board in the product — lessons,
tactics, play and analysis all use the same engine.

- Legal move generation with pins, checks and king safety.
- Castling (both sides, including rook movement), en passant, promotion (Q/R/B/N).
- Check, checkmate, stalemate, 50-move rule, threefold repetition and insufficient material.
- FEN parsing with validation, round-trip serialization, custom starting positions.
- SAN with disambiguation and `+` / `#` suffixes.
- UCI move parsing/serialization with legality validation.
- PGN import/export, including result and move-number handling.
- Undo/redo, move history, event-based controller. `reset()` preserves listeners.

---

## 🤖 Agents and bot levels

The named bot levels are coherent difficulty steps, not a raw slider:

| Level | Name | Rating | Behaviour |
|---|---|---|---|
| 1 | Absolute beginner | 400 | Mostly random, occasional captures. |
| 2 | Beginner | 700 | Shallow search with deliberate mistakes. |
| 3 | Easy | 1000 | Shallow alpha-beta search. |
| 4 | Intermediate | 1300 | Deeper search, fewer blunders. |
| 5 | Advanced | 1600 | Strong local search. |
| 6 | Expert | 1900 | Deepest bundled search. |

The lab agents remain available: **Random**, **Heuristic**, **Minimax + alpha-beta**,
**Reinforcement Learning** and **Neural Network** (the same value network used greedily).
The Minimax vs RL contrast is deliberate: one agent searches, the other learns.

## 🧠 How the learning actually works

```
board position
   │  encode (board.js → featuresToVector)
   ▼
10-number feature vector  ──►  NeuralNetwork 10→24→16→1  ──►  V(s) ∈ [-1, 1]
   │
   │  for every legal move: simulate it, encode s′, score = -V(s′)
   ▼
candidate ranking  ──►  ε-greedy selection (explore with prob. ε / exploit otherwise)
   │
   │  after the move: reward = f(captures, check, mate) from the reward table
   ▼
experience (s, a, r, s′, done)  ──►  replay memory
   │
   │  TD target = r + γ · V(s′)   (or r if done)
   ▼
backpropagation + gradient descent on V(s) ≈ target
```

The network is a real MLP written from scratch in `src/ai/neuralNetwork.js` (forward,
backprop, gradient descent). Open the file; every equation is commented.

---

## 🧪 Analysis is honest

The bundled analyser is the project's own alpha-beta search, labelled
**“Chess AI Lab local engine (alpha-beta)”** everywhere it is used. It is not Stockfish.
`src/analysis/stockfishAdapter.js` is an optional adapter that only activates when a
Stockfish binary/engine is explicitly provided by the host; the UI never claims Stockfish is
running when it is not.

Training analysis (the AI Lab) and game analysis (the Analysis section) are separate: the
former explains the neural agent, the latter evaluates a human game with a deterministic
search.

---

## 💾 Persistence

All progress lives in `localStorage`; every key is versioned and migrated on load.

| Key | Contents |
|---|---|
| `chess-platform.profile.v1` | XP, level, streak, daily goals, lessons, exercises, tactics rating/history, games, missions, achievements, settings. |
| `chess-platform.content.v1` | Admin-authored lessons, drafts, publications and version snapshots. |
| `chess-ai-lab.*` | Original lab keys: model, replay memory, hyperparameters, rewards, metrics, settings, games, experiments, arena results, theme. |

The profile supports export, import and reset. JSON import is validated before it replaces
state; corrupt data falls back to a fresh profile instead of crashing.

---

## 📁 Project structure

```
chess-ai-lab/
├── index.html                     # React mount point
├── package.json                   # dev / build / test scripts
├── vite.config.js                 # Vite + React + Tailwind + Vitest
├── PROJECT_AUDIT.md               # audit, decisions, phases
├── docs/
│   ├── ARCHITECTURE.md            # module map, domain models, data flow
│   ├── ROADMAP.md                 # delivered phases + deferred backend design
│   └── UI_EVALUATION.md           # UI stack decision (HeroUI) + v1 history
├── test/
│   ├── smoke.test.mjs             # engine + AI suite (Node, no DOM)
│   ├── platform.test.mjs          # notation, curriculum, tactics, profile, analysis (Node)
│   ├── app.shell.test.jsx         # routes, shell, drawer, theme, all sections (Vitest)
│   ├── features.test.jsx          # deep flows: analysis, tactics, bot, training, arena, admin
│   └── setup.js                   # canvas, matchMedia, storage and layout shims
└── src/
    ├── main.jsx                   # React entry (router + styles)
    ├── lab.js                     # domain container (framework-free singletons)
    ├── app/                       # composition root: App, routes, layout, providers, styles
    ├── features/                  # one folder per section (pages, hooks, sub-views)
    ├── shared/                    # design-system kit, hooks, lib (HeroUI adapters)
    ├── chess/                     # engine: board, moves, rules, notation, game
    ├── ai/                        # MLP, RL agent, heuristic, minimax, botLevels
    ├── training/                  # self-play loop, metrics, experiments
    ├── academy/curriculum.js      # 9 levels → units → lessons → steps
    ├── platform/                  # profile, gamification, tactics, contentStore
    ├── analysis/                  # local analyser, classifications, samples
    ├── visualization/             # board renderer, network view, charts, exerciseBoard
    ├── data/lessons.js            # AI lesson content
    └── storage/storage.js         # lab persistence + model import/export
```

Layers only depend downwards: the chess engine knows nothing about AI or React; the AI
knows nothing about React; features consume the domain through `useLab()` and the
shared kit. Each layer can be replaced independently.

---

## 🧪 Try this first (5-minute tour)

1. **Academy** → open the first unlocked lesson and finish it. Watch XP and the streak update.
2. **Tactics** → solve today's puzzle. Open *Show solution* on another puzzle to see the
   failed-review queue fill.
3. **Play** → pick the *Easy* bot, enable *AI Thinking Mode*, finish a game, then press
   **Analyse game**.
4. **Analysis** → paste your own PGN, set depth 2, and read the move table and key moments.
5. **AI Lab** → run all agents on one position, then open **Training** and start a short run.
6. **Admin** → create a one-step lesson, publish it, and find it at the end of level 0.

---

## ⚠️ Honest limitations

- **Local only.** Profiles, progress and content live in `localStorage` in one browser.
  There are no accounts, no cloud sync and no server.
- **No online multiplayer.** Hot-seat and bot play are real. Online play, server-authoritative
  clocks, matchmaking, Glicko-2 ratings, leaderboards and anti-cheat require a backend and are
  designed (see `docs/ROADMAP.md`), not simulated.
- **No server-side admin.** The Admin section is an honest local authoring workspace. Roles,
  audit logs and multi-author publishing need the backend.
- **The analyser is local alpha-beta**, not Stockfish. Depth is deliberately capped for browser
  responsiveness.
- **The tactics bank is small** (12 original puzzles) and authored for this project under
  CC BY-SA 4.0. It is a real trainer, not a commercial puzzle database.
- **The RL model is toy-scale**: a few hundred parameters. It learns material-grabbing
  behaviour, not grandmaster chess.
- **“Neural Network” bot mode** is the value network used greedily; it is not a separate
  architecture.
- **Languages:** the interface is fully bilingual (English/Spanish) with a header
  switch, browser detection and a persisted choice. Tactics puzzles and AI lessons are
  translated both ways. The academy curriculum ships in its authored Spanish, and
  technical validation messages stay in English; both are explicit v1 scope cuts.
- Biological metaphors stop at the **AI vs Brain** section.
- **No formal WCAG audit yet.** Keyboard board navigation, landmarks, live regions and
  focus styles are implemented, but a full assistive-technology pass is future work.

---

## ♿ Accessibility

- The sidebar is a list of real router links with `aria-current="page"`, and a skip
  link jumps straight to the content region.
- Below 1024 px navigation moves into a HeroUI drawer with focus trapping, `Escape` to
  close, and close-on-navigation. React Aria owns labelling, focus and keyboard
  behaviour for all HeroUI controls (dialogs, tabs, selects, sliders, switches, tables).
- Board squares expose `role="gridcell"`, a readable square/piece name and one roving tab
  stop. Arrow keys move focus; Enter/Space activates the square. Locked boards are marked
  `aria-disabled`.
- Exercise feedback uses a polite live region, and focus-visible outlines are defined for
  every interactive element.
- Dark and light themes share the same semantic colours; `prefers-reduced-motion` disables
  non-essential animation.
- The UI stack decision is documented in `docs/UI_EVALUATION.md`.
- What is still missing: a formal WCAG audit and a full screen-reader pass across every
  page. These are tracked in `docs/ROADMAP.md`.

---

## 🔐 Security posture (static build)

- All imported FEN/PGN/JSON is parsed and validated; PGN size is capped before analysis.
- The profile importer rejects malformed payloads and merges only known fields.
- The app renders user-authored content as text nodes/DOM nodes, not via `innerHTML` with
  untrusted values.
- There is no auth, no server and no secret in the client. Production hardening (CSP headers,
  rate limiting, audit logging, server-side authorization) belongs to the backend phase.
