<p align="center">
  <img src="brand/png/social/readme-banner.png" alt="Shatria — Learn chess with AI" width="100%">
</p>

<p align="center">
  <b>Learn chess with AI.</b> An open source chess academy, tactics trainer, bot arena and live online
  platform — with a neural network you can open up and inspect.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-ffb22e?style=flat-square&labelColor=1c1a17"></a>
  <img alt="Tests" src="https://img.shields.io/badge/tests-166%20passing-3ecf8e?style=flat-square&labelColor=1c1a17">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-API-3178c6?style=flat-square&labelColor=1c1a17">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&labelColor=1c1a17">
  <img alt="NestJS 11" src="https://img.shields.io/badge/NestJS-11-e0234e?style=flat-square&labelColor=1c1a17">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Prisma-4169e1?style=flat-square&labelColor=1c1a17">
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-ffb22e?style=flat-square&labelColor=1c1a17"></a>
</p>

<p align="center">
  <a href="#-quick-start">Quick start</a> ·
  <a href="#-features">Features</a> ·
  <a href="#-architecture">Architecture</a> ·
  <a href="#-engineering-highlights">Engineering highlights</a> ·
  <a href="#-roadmap">Roadmap</a> ·
  <a href="README.es.md">Leer en español</a>
</p>

---

## What is Shatria?

Shatria (the name nods to *shatranj*, the ancestor of chess) is a full-stack platform for **learning chess and
understanding AI at the same time**. You can study a 48-lesson academy, train tactics, play bots from 400 to 1900,
analyse your games, add friends, challenge them to live games with a server-owned clock — and then open the
*AI Lab* to watch a from-scratch neural network and reinforcement-learning agent learn the game.

It is built as a **portfolio-grade open source project**: real accounts, a real economy, real-time play, a rules
engine shared by client and server, and a test suite that exercises all of it. No ML libraries, no fake data, and
a deliberate habit of documenting what is *not* done.

<p align="center">
  <img src="docs/screenshots/dashboard-dark.png" alt="Shatria dashboard in the dark theme" width="49%">
  <img src="docs/screenshots/academy-dark.png" alt="Academy with 9 levels of lessons" width="49%">
  <img src="docs/screenshots/play-dark.png" alt="Play page with the board and AI Thinking Mode" width="49%">
  <img src="docs/screenshots/tactics-light.png" alt="Tactics trainer in the light theme" width="49%">
</p>
<p align="center"><sub>Dark and light themes, English and Spanish. Screenshots are of a guest session.</sub></p>

## ✨ Features

### Learn
- **Academy** — 9 levels, 48 lessons, graded exercises on a real board (find the move, click the square, choice,
  true/false, ordering). Sequential unlocking, XP and streaks.
- **Tactics** — puzzles by theme, a daily puzzle, an Elo-style solver rating, hints and a review queue for the
  ones you missed. Every solution is played move by move on the real engine.
- **Analysis** — paste a PGN or analyse a saved game: per-move evaluation, classifications (precise … blunder),
  accuracy per side, critical moments and recommendations. Honest about its engine (own alpha-beta, not Stockfish).

### Play
- **Bots** — six named levels (400–1900) plus the lab agents, with full rules and an optional *AI Thinking Mode*.
- **Live online games** — create a room, share the link, play with a **server-owned clock**, draw offers,
  resignation and reconnection. Moves are re-validated by the server on every turn.
- **Glicko-2 ratings** per time control (bullet / blitz / rapid), rated or friendly games, provisional marks.

### Social (privacy by default)
- **Public profile** at `/u/handle` and **leaderboards** by category — both strictly opt-in.
- **Friends** — search, requests, block, friends-only ranking, in-app notifications and **challenges** to a game.
- **Saved games** in your account (multi-device), downloadable as PGN, and **shareable read-only links** that
  anyone can open and analyse.

### AI Lab (the educational core)
- A multilayer perceptron written from scratch (forward pass, backprop, gradient descent), a reinforcement-learning
  agent with replay memory and ε-greedy exploration, plus heuristic, minimax and random agents.
- Interactive views: neuron activations, training metrics, A/B experiments, an agent arena with a persistent
  ranking, and 16 short lessons that explain the ideas.

### Product
- **Accounts and economy** — scrypt-hashed passwords, HttpOnly sessions, server-decided XP and coins, a cosmetics
  shop (boards, pieces, avatars) with transactional purchases.
- **Design system** — warm *Ink & Amber* identity with full dark/light themes (`brand/`), bilingual UI (EN/ES),
  keyboard-accessible board and navigation.

## 🚀 Quick start

Requirements: **Node.js ≥ 22**, **pnpm ≥ 10**, and **PostgreSQL 14+** (or Docker).

```bash
git clone https://github.com/Srfilif/shatria.git
cd shatria
pnpm install

docker compose up -d                      # PostgreSQL (dev + test databases). Skip if you have your own
cp apps/api/.env.example apps/api/.env    # adjust DATABASE_URL if needed
pnpm dev                                  # API on :4000 and web on :5173
```

Open <http://localhost:5173>. The schema is applied automatically on start. Guest mode works without an account;
register to unlock the wallet, friends, ratings and online play.

| Command | What it does |
|---|---|
| `pnpm dev` | API + web with hot reload |
| `pnpm test` | All suites: API integration (real HTTP + PostgreSQL), engine, platform, UI |
| `pnpm build` | Production build of the client |
| `pnpm start` | API serving the built client on a single origin (`:4000`) |
| `pnpm db:reset` | Drop and recreate the database tables (destructive, dev only) |
| `node brand/build.mjs` | Regenerate logos, icons, tokens and the brand guide |

## 🐳 Deployment

One Docker image serves the API and the client; PostgreSQL is the only dependency. Migrations are applied on start
(`prisma migrate deploy`). Required variables, HTTPS and proxy notes: **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## 🧱 Architecture

```mermaid
flowchart LR
  subgraph Client["apps/web — React 19 · HeroUI · Vite"]
    UI[Features and pages]
    Lab[Local domain: academy · tactics · AI lab]
  end
  subgraph Server["apps/api — NestJS 11 · Prisma"]
    REST[REST + Server-Sent Events]
    Rooms[Rooms: clocks · moves · Glicko-2]
    Social[Friends · notifications · public profiles]
  end
  Core[["packages/chess-core<br/>rules engine (ESM)"]]
  DB[(PostgreSQL)]

  UI --> REST
  Lab --> Core
  UI -. same rules .-> Core
  Rooms --> Core
  REST --> DB
  Rooms --> DB
  Social --> DB
```

| Area | Technology |
|---|---|
| Client | React 19, React Router 7, HeroUI v3 + Tailwind CSS 4, Vite 8 |
| Server | NestJS 11, Prisma 6, PostgreSQL, class-validator |
| Real time | Server-Sent Events + REST (no extra dependency, works with cookies and proxies) |
| Shared | `packages/chess-core` — one rules engine used by the browser **and** the server |
| Tests | `node:test` over real HTTP + isolated PostgreSQL schemas, Vitest + Testing Library, plain-Node domain suites |
| CI | GitHub Actions (tests + build), CodeQL, Dependabot |

```
shatria/
├── apps/
│   ├── web/            React client (features/, shared/, academy/, ai/, analysis/, platform/…)
│   └── api/            NestJS API (auth, account, progress, shop, social, rooms, domain/)
├── packages/
│   └── chess-core/     board, moves, rules, SAN/UCI/PGN — shared by web and api
├── brand/              logos, icons, banners, tokens and the brand guide (generated)
├── docs/               architecture, roadmap, social plan, UI evaluation, screenshots
└── .github/            CI, CodeQL, Dependabot, issue and PR templates
```

## 🔧 Engineering highlights

What this project demonstrates, beyond "it renders a board":

- **Server-authoritative real-time games.** The server replays the game with the shared engine on every move,
  validates legality and turn, owns the clocks (with increment and automatic flagging), resolves draws and
  resignations, and stores the result. The client is never trusted for any of it.
- **Verified rating maths.** Glicko-2 implemented from the paper and checked against its worked example
  (1464.06 / 151.52 / 0.05999). Ratings live per time-control pool; short or friendly games do not count.
- **One engine, two runtimes.** The rules engine lives in `packages/chess-core` and is imported by both the
  browser and the API — no second implementation to drift.
- **Privacy by design.** Public data is opt-in; a private and a missing profile return the identical `404`; no
  email ever appears in a public or friends payload; share links are unguessable and revocable.
- **Tested at the right level.** 166 automated tests, including end-to-end API suites with two simulated players,
  a live Server-Sent Events stream, a backdated-clock timeout, and privacy assertions.
- **Honest scope.** Limitations are documented, not hidden (see [Security](SECURITY.md) and
  [Known limitations](#-known-limitations)).
- **A real design system.** Generated brand kit with tokens for CSS, Tailwind and HeroUI, light and dark themes,
  contrast-checked palette, outlined-text logos and social banners.

## 🔐 Security

Passwords use scrypt; sessions are opaque tokens stored as hashes in HttpOnly cookies; every payload is validated;
rewards, ratings and results are decided by the server; and responses carry a strict Content-Security-Policy and
the usual hardening headers. Read the full policy, reporting process and known gaps in
**[SECURITY.md](SECURITY.md)**.

## 🚧 Known limitations

- No email verification or password reset yet; no account deletion endpoint.
- One API process: the rate limiter and the live-game subscribers live in memory (a shared store such as Redis is
  needed to scale out).
- Online games have no anti-cheat beyond requiring an account and server-side rules.
- The analyser is the project's own alpha-beta search, **not Stockfish**; the RL model is toy-scale.
- Season resets for rankings, in-game chat and moderation tools are not built.
- The academy curriculum is authored in Spanish; the interface itself is fully bilingual.
- No formal accessibility audit or penetration test has been done.

## 🧭 Roadmap

Detailed plans live in [`docs/`](docs). Next up:

- [ ] AI coach: personal error review turned into puzzles, spaced repetition, a daily study plan
- [ ] Opening repertoire trainer
- [ ] Seasons and archived leaderboards
- [ ] Email verification, password reset, account deletion and data export
- [ ] Chat with moderation and reporting
- [ ] Optional Stockfish adapter packaged separately

## 🤝 Contributing

Contributions are welcome — bug reports, translations, puzzles, accessibility fixes and features.
Start with **[CONTRIBUTING.md](CONTRIBUTING.md)** and the **[Code of Conduct](CODE_OF_CONDUCT.md)**.
Found a vulnerability? Please follow **[SECURITY.md](SECURITY.md)** instead of opening a public issue.

## 📄 License

Code is released under the **[MIT License](LICENSE)**. The name *Shatria*, its logo and the identity in `brand/`
are not licensed for use as another project's identity. Third-party fonts, libraries and the tactics puzzle bank
(CC BY-SA 4.0) are listed in **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)**.

## 👤 Credits

Created and maintained by **Andres Felipe Angel Imbacuan** ([**Srfilif**](https://github.com/Srfilif)) —
[**www.srfilif.dev**](https://www.srfilif.dev).

If Shatria is useful to you, or you are a recruiter or engineer who would like to talk about the code, I would love
to hear from you: ⭐ the repository, open an issue, or say hello through the website.

Built with the help of the open source community: React, NestJS, Prisma, HeroUI, Tailwind CSS, Vite, and the
Space Grotesk, Inter and JetBrains Mono typefaces. Thank you.

<p align="center"><sub>♟ Learn · Train · Play</sub></p>
