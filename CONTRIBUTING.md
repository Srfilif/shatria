# Contributing to Shatria

Thanks for wanting to help. Shatria is a learning project, so clear code, tests and honest limitations
matter more than speed. Please read the [Code of Conduct](CODE_OF_CONDUCT.md) first.

## Ways to contribute

- **Report a bug** with the [bug template](.github/ISSUE_TEMPLATE/bug_report.yml): steps, what you expected,
  what happened, browser and OS.
- **Suggest a feature** with the feature template. Say who benefits and how it fits the learning goal.
- **Improve content:** puzzles, lesson text, translations (English/Spanish), accessibility fixes.
- **Fix code:** pick an issue labelled `good first issue` or `help wanted`.
- **Security issues:** do not open a public issue. See [SECURITY.md](SECURITY.md).

## Set up

Requirements: Node.js ≥ 22, pnpm ≥ 10 and PostgreSQL 14+ (or Docker).

```bash
git clone https://github.com/Srfilif/shatria.git
cd shatria
pnpm install

docker compose up -d                       # PostgreSQL with the dev and test databases (optional)
cp apps/api/.env.example apps/api/.env     # adjust DATABASE_URL if you do not use Docker
pnpm dev                                   # API :4000 + web :5173 (applies the schema on boot)
```

## Before you open a pull request

```bash
pnpm test    # API integration, engine, platform and UI suites
pnpm build   # production build of the client
```

Both must pass. If you changed behaviour, add or update a test: bug fixes need a test that fails without
the fix.

### Conventions

- **Small, focused PRs.** One idea per pull request, with a description of the *why*.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `test:`,
  `refactor:`, `chore:`).
- **Layering:** the chess engine (`packages/chess-core`) knows nothing about React or the AI; the AI knows
  nothing about React; features use the domain through `useLab()` and the shared kit. Keep it that way.
- **Server decides:** rewards, ratings, results, clocks and ownership are computed on the server. Never trust
  the client for them.
- **Privacy by default:** anything public must be opt-in. Never put an email in a public or friends payload.
- **i18n:** every user-facing string goes in both `en.js` and `es.js` (a test enforces parity).
- **Accessibility:** keep keyboard support, labels and focus styles. Prefer real links and buttons.
- **Honesty:** do not make the UI claim something that does not exist. Document limits instead of faking.
- **Brand:** use the tokens in `brand/` and follow the guide in `brand/guide/index.html`.

### Where things live

| Path | What |
|---|---|
| `apps/web` | React 19 + HeroUI client |
| `apps/api` | NestJS 11 + Prisma API |
| `packages/chess-core` | Shared rules engine (client and server) |
| `brand/` | Logos, icons, tokens, guide (`node brand/build.mjs` regenerates) |
| `docs/` | Architecture, roadmap, social plan, UI evaluation |

## License

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).
