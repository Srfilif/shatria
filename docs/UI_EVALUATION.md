# UI Evaluation — shadcn/ui vs HeroUI vs the native design system

**Question:** should the platform adopt shadcn/ui or HeroUI for its interface?

**Short answer (v2, current):** the product migrated to React 19 + React Router + HeroUI
v3 + Tailwind CSS v4. HeroUI was chosen as the component system; a small owned kit in
`src/shared/ui/` adapts it (buttons, cards, form fields, feedback, tables, layout) so
features depend on project-owned abstractions. The chessboard, network diagram, charts
and evaluation visuals remain owned, framework-free code. Sections 1–5 below are the
original v1 evaluation, kept as the decision record; section 6 describes what changed.

**Short answer (v1, historical):** neither could be installed without a framework
migration. The interface was rebuilt as a small, native design system that follows the
shadcn philosophy (tokens + composable primitives + owned code) while staying inside the
zero-build vanilla ES-module architecture. If the project ever moved to React, shadcn/ui
was the recommended target.

---

## 1. What each option actually requires

| | **shadcn/ui** | **HeroUI** (formerly NextUI) | **Native design system (chosen)** |
|---|---|---|---|
| Runtime | React 18/19 | React 18/19 | none — plain DOM + ES modules |
| Styling | Tailwind CSS + CSS variables | Tailwind CSS + its own theme plugin | hand-written CSS custom properties |
| Build step | required (Tailwind/PostCSS, bundler) | required | none (`npm start` serves the folder) |
| Code ownership | copy-paste components into the repo | npm package, themed through config | primitives owned in `src/ui/` |
| Component set | Radix primitives + Tailwind recipes | 50+ components incl. date pickers, tables, modals | the primitives this app needs (buttons, tags, progress, tabs, toasts, modals, empty states…) |
| Accessibility | strong (Radix) | strong, built in | implemented manually (roles, labels, focus, keyboard, reduced motion) |
| Bundle cost | small per component, but React + Tailwind infra | larger component library | ~0 KB extra; CSS only |
| Fit for this repo | **incompatible today** | **incompatible today** | **exact fit** |

Both libraries assume the same stack: **React + Tailwind + a bundler**. Chess AI Lab is a
deliberately conventional web app: `index.html` + ES modules served statically, no
transpiler, no framework, no virtual DOM. Adopting either would mean rewriting all 15
panel renderers and introducing a build pipeline — a framework migration disguised as a
styling change.

## 2. Which library is better *if* React enters the picture

- **shadcn/ui** — recommended. The project would own the component code, so the chess
  board, analysis tables and academy path can keep their exact behaviour while reusing
  accessible Radix primitives. It is the lower-risk choice for a product with very custom
  screens (a chessboard is not a generic UI component).
- **HeroUI** — faster for a greenfield CRUD product. The prebuilt components look great out
  of the box, but theming authoring-heavy layouts and escaping its opinions costs more than
  it saves here. Its heaviest components (tables, modals) duplicate what is already written.

For this repository, the honest conclusion is: **do not migrate for styling alone.**

## 3. What was actually built

A shadcn-inspired native system, in the two existing stylesheets and the existing module
layer — no new dependency, no build step, no duplicated component logic.

### Design tokens (`src/styles.css`)

- Semantic colour tokens for dark and light themes: `--bg`, `--panel`, `--panel-2/3`,
  `--border`, `--text`, `--muted`, `--accent`, `--accent-2`, `--success`, `--danger`,
  `--warn`, `--accent-ink`, `--accent-soft`, `--ring`, `--gradient`.
- Radius scale (`--radius-sm`, `--radius`, `--radius-lg`), elevation tokens
  (`--shadow`, `--shadow-sm`) and a display-font token for headings.
- `color-scheme` is declared per theme, so native controls (scrollbars, selects, inputs)
  follow the active theme.

### Primitives (CSS + `src/ui/components.js`)

Buttons (primary/secondary/small/tiny/danger), icon buttons, inputs/selects/textareas,
switches, chips, tags, tabs, progress bars, level rings, stat cards, banners, empty states,
inline loading, toasts and modals. Every selector used by the panels was preserved; the
change is visual, not structural.

### Responsive model

| Breakpoint | Behaviour |
|---|---|
| ≥ 1181 px | full sidebar, fluid content up to 1480 px |
| ≤ 1180 px | 3-column dashboards collapse, tactics/analysis side panels move under the board |
| ≤ 980 px | sidebar becomes an off-canvas drawer with scrim; header shows the menu button; boards stack |
| ≤ 640 px | fluid board sizing, single-column panels, compact spacing and controls |
| ≤ 420 px | stat grids and mission/achievement cards collapse to one column |

### Navigation drawer

- Real `<button>` toggle with `aria-expanded` and `aria-controls`, plus an explicit close
  button inside the drawer.
- Closes on scrim click, `Escape`, section selection and when the viewport grows past the
  breakpoint; focus returns to the toggle so keyboard users are never stranded.
- `body.nav-open` locks background scrolling.

### Accessibility and motion

Skip link, landmarks, `aria-current="page"`, focus-visible outlines, labelled board
`gridcell`s with a roving tabindex and arrow-key navigation, live feedback regions, and
`prefers-reduced-motion` support were kept and re-checked against the new markup.

## 4. Honest limitations

- No formal WCAG audit or full screen-reader pass yet (tracked in `docs/ROADMAP.md`).
- The design system is intentionally small; it covers the primitives this product uses, not
  a general-purpose component library.
- Layouts were verified visually with headless Edge at 1440, 834 and 390 px in both themes,
  but screenshot comparison is not yet automated in CI.

## 5. Migration path (only if React becomes a requirement)

1. Keep `src/chess`, `src/ai`, `src/platform` and `src/academy` untouched — they are already
   framework-agnostic.
2. Introduce Vite + React + Tailwind and map the existing CSS variables into Tailwind
   theme tokens.
3. Port panels one at a time, starting with Academy and Analysis (highest UI complexity).
4. Adopt shadcn/ui primitives where they map cleanly; keep the custom chessboard, evaluation
   bar and move table as owned components.
5. Re-run the existing platform and engine suites unchanged — they do not depend on the UI.

That migration is a product decision, not a prerequisite for a good interface.

---

## 6. What changed in v2 (React + HeroUI migration)

The migration from section 5 happened. The domain (`src/chess`, `src/ai`, `src/platform`,
`src/academy`, `src/training`, `src/analysis`, `src/storage`, `src/lab.js`) is untouched;
the UI was rebuilt as:

- **React 19 + React Router** with one lazy route per section (`src/app/routes.jsx`).
- **HeroUI v3** (React Aria based) + **Tailwind CSS v4** for components and styling.
- An owned kit (`src/shared/ui/`) that adapts HeroUI: `Btn`/`LinkButton` map
  `onClick`/`disabled` to React Aria's `onPress`/`isDisabled`; form fields, tables,
  toasts and dialogs expose project-level APIs. Features import the kit first and
  HeroUI directly only for overlay/complex components (Drawer, Modal, Tabs, Accordion).
- Framework-free visualizers (board, pieces, network diagram, canvas charts, exercise
  board) mounted through hook bridges (`src/shared/hooks/boards.js`), styled by the
  hand-written `src/app/styles/chess.css` — Tailwind never reaches into their DOM.
- The AI Thinking Mode pipeline, previously an imperative DOM visualizer, is now a pure
  React view over the agent's candidate data.

Why HeroUI over shadcn/ui in the end: the migration brief required HeroUI. The owned
kit preserves the shadcn philosophy (project-owned abstractions over accessible
primitives) while meeting that requirement, and the custom chess visuals stayed owned
code exactly as section 5 prescribed.
