# Third-party notices

Shatria's own source code is released under the [MIT License](LICENSE). It builds on the open source
projects and content below, each under its own license.

## Fonts (SIL Open Font License 1.1)

| Font | Use | Source |
|---|---|---|
| Space Grotesk | Headings, wordmark | <https://fonts.google.com/specimen/Space+Grotesk> |
| Inter | Interface text | <https://rsms.me/inter/> |
| JetBrains Mono | Notation, numbers, code | <https://www.jetbrains.com/lp/mono/> |

The logo and banner SVGs in `brand/` contain **outlined glyphs** derived from Space Grotesk and Inter
(`brand/src/glyphs.json`). The OFL allows this, including embedding in artwork, provided the fonts are not
sold on their own. The fonts remain under their original licenses.

## Main runtime libraries

| Project | License |
|---|---|
| React, React DOM | MIT |
| React Router | MIT |
| HeroUI (`@heroui/react`), React Aria Components | MIT / Apache-2.0 |
| Tailwind CSS | MIT |
| Framer Motion | MIT |
| NestJS (`@nestjs/*`) | MIT |
| Express | MIT |
| Prisma (`prisma`, `@prisma/client`) | Apache-2.0 |
| class-validator, class-transformer | MIT |
| RxJS | Apache-2.0 |

Development tooling (Vite, Vitest, Testing Library, jsdom, TypeScript, ts-node) is used under its own
open source licenses (MIT, Apache-2.0 or BSD). Run `pnpm licenses list` for the full, current inventory.

## Algorithms and ideas (no code copied)

- **Glicko-2** rating system by Mark E. Glickman — the algorithm is published openly; the implementation in
  `apps/api/src/domain/glicko2.ts` is original and verified against the worked example in the paper.
- **Elo** rating, **alpha-beta pruning**, **temporal-difference learning** and **backpropagation** are
  standard, public algorithms implemented from scratch.
- The neural network and reinforcement-learning agent are original code; no machine-learning library is used.

## Content

- **Tactics puzzle bank** (`apps/web/src/platform/tactics.js`): 12 positions authored for this project and
  released under **CC BY-SA 4.0**. No scraped or third-party problem sets.
- **Academy curriculum and AI lessons**: original text written for this project (MIT, as the code).
- **Chess piece artwork** (`apps/web/src/visualization/pieces.js`): vector pieces drawn for this project on the
  conventional 45×45 chess-diagram grid. If you believe any shape reproduces a third-party set, please open an
  issue and it will be redrawn or credited.

## Brand

The name **Shatria**, its logo and the visual identity in `brand/` are the property of the author and are not
covered by the MIT license for use as another project's identity (see `LICENSE`).

## Stockfish

Stockfish is **not** bundled. `apps/web/src/analysis/stockfishAdapter.js` is an optional adapter that only
activates if a Stockfish engine is supplied by the host. Stockfish is licensed under the GPL-3.0; if you bundle
it, comply with that license.
