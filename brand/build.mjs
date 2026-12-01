// Kit de marca Shatria (paleta Ámbar). Uso: node brand/build.mjs
// Genera SVG, tokens, manifest e icono .ico. Para PNG: node brand/render.mjs
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { guide } from './guide.mjs'

const root = dirname(fileURLToPath(import.meta.url))
export const C = { ink: '#1c1a17', amber: '#ffb22e', paper: '#f7f1e6', stone: '#8f8672' }
const G = JSON.parse(readFileSync(join(root, 'src/glyphs.json'), 'utf8')) // contornos de Space Grotesk e Inter (SIL OFL)

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
export const mix = (p, q, t) => '#' + hex(p).map((v, i) => Math.round(v + (hex(q)[i] - v) * t).toString(16).padStart(2, '0')).join('')

// ---- texto convertido a curvas ----
export function measure(str, font, size, ls = 0) {
  const f = G[font], s = size / f.upm
  return [...str].reduce((w, ch) => w + (f.glyphs[ch]?.w ?? 0) * s + ls * size, 0) - ls * size
}
export function text(str, font, size, x, y, fill, { anchor = 'start', ls = 0 } = {}) {
  const f = G[font], s = size / f.upm, w = measure(str, font, size, ls)
  let cx = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x, out = ''
  for (const ch of str) {
    const g = f.glyphs[ch]
    if (g?.d) out += `<path transform="translate(${cx.toFixed(2)} ${y}) scale(${s.toFixed(5)})" d="${g.d}"/>`
    cx += (g?.w ?? 0) * s + ls * size
  }
  return `<g fill="${fill}">${out}</g>`
}
const WM = (fill, size, x, y, o = {}) => text('shatria', 'sg700', size, x, y, fill, { ls: -0.02, ...o })

// ---- la dama ----
const PTS = [[26, 22], [50, 15], [74, 22], [40, 36], [60, 36], [50, 62], [40, 76], [60, 76]]
const NET = 'M26 22L40 36L50 15L60 36L74 22M40 36L50 62L60 36M50 62L40 76M50 62L60 76M40 76L60 76'
const BODY = '<path d="M30 50L26 22L40 38L50 15L60 38L74 22L70 50Z"/><rect x="31" y="49" width="38" height="7" rx="3.5"/><path d="M36 56Q38 72 29 83H71Q62 72 64 56Z"/><rect x="23" y="82" width="54" height="9" rx="4.5"/>'
const nodes = (f) => PTS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i < 3 ? 4 : 3.2}" fill="${f}"/>`).join('')
const net = (s, w = 2.2) => `<path d="${NET}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linejoin="round"/>`
const queen = (b, l, n) => `<g fill="${b}">${BODY}</g>${net(l)}${nodes(n)}`
const solid = (b) => `<g fill="${b}">${BODY}</g>`
let uid = 0
const mono = (ink) => { const id = `m${uid++}`; return `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><rect width="100" height="100" fill="#fff"/>${net('#000', 2.6)}${nodes('#000')}</mask></defs><g fill="${ink}" mask="url(#${id})">${BODY}</g>` }

const THEMES = {
  color: { body: C.ink, line: C.amber, node: C.amber, text: C.ink },
  'on-dark': { body: C.paper, line: C.ink, node: C.amber, text: C.paper },
  black: { mono: '#000000', text: '#000000' },
  white: { mono: '#ffffff', text: '#ffffff' },
  amber: { mono: C.amber, text: C.amber },
}
const mk = (t) => (t.mono ? mono(t.mono) : queen(t.body, t.line, t.node))
const svg = (w, h, inner, vb = `0 0 ${w} ${h}`) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${w}" height="${h}" role="img" aria-label="Shatria">${inner}</svg>\n`

const files = {}
const add = (p, s) => { files[p] = s }

// ---- logos ----
const hw = Math.ceil(112 + measure('shatria', 'sg700', 64, -0.02) + 6)
for (const [n, t] of Object.entries(THEMES)) {
  const suf = n === 'color' ? '' : `-${n}`
  add(`logo/shatria-mark${suf}.svg`, svg(100, 100, mk(t)))
  add(`logo/shatria-lockup-horizontal${suf}.svg`, svg(hw, 100, mk(t) + WM(t.text, 64, 112, 68)))
  add(`logo/shatria-lockup-stacked${suf}.svg`, svg(280, 190, `<g transform="translate(90 0)">${mk(t)}</g>` + WM(t.text, 56, 140, 162, { anchor: 'middle' })))
  add(`logo/shatria-wordmark${suf}.svg`, svg(Math.ceil(measure('shatria', 'sg700', 100, -0.02)) + 4, 104, WM(t.text, 100, 2, 78)))
}

// ---- iconos de app ----
add('icons/favicon.svg', svg(100, 100, `<rect width="100" height="100" rx="22" fill="${C.ink}"/><g transform="translate(6 4) scale(.88)">${solid(C.amber)}</g>`))
add('icons/app-icon.svg', svg(512, 512, `<rect width="512" height="512" rx="112" fill="${C.ink}"/><g transform="translate(76 70) scale(3.6)">${queen(C.paper, C.ink, C.amber)}</g>`))
add('icons/app-icon-maskable.svg', svg(512, 512, `<rect width="512" height="512" fill="${C.ink}"/><g transform="translate(86 76) scale(3.4)">${queen(C.paper, C.ink, C.amber)}</g>`))
add('icons/android-adaptive-foreground.svg', svg(432, 432, `<g transform="translate(76 66) scale(2.8)">${queen(C.paper, C.ink, C.amber)}</g>`))
add('icons/android-adaptive-background.svg', svg(432, 432, `<rect width="432" height="432" fill="${C.ink}"/>`))
add('icons/safari-pinned-tab.svg', svg(100, 100, solid('#000000')))
add('icons/manifest.webmanifest', JSON.stringify({
  name: 'Shatria', short_name: 'Shatria', description: 'Aprende ajedrez con IA',
  start_url: '/', display: 'standalone', background_color: C.ink, theme_color: C.ink, lang: 'es',
  icons: [
    ...[192, 512].map((s) => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any' })),
    ...[192, 512].map((s) => ({ src: `maskable-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'maskable' })),
    { src: 'app-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
  ],
}, null, 2) + '\n')

// ---- banners y redes ----
const dark = { bg: C.ink, body: C.paper, line: C.ink, node: C.amber, name: C.paper, tag: C.amber, sub: C.stone, grid: C.paper }
const light = { bg: C.paper, body: C.ink, line: C.paper, node: C.amber, name: C.ink, tag: '#8f5a05', sub: '#6b6454', grid: C.ink }
const board = (p, id) => `<defs><pattern id="${id}" width="160" height="160" patternUnits="userSpaceOnUse"><rect width="80" height="80" fill="${p.grid}" opacity=".05"/><rect x="80" y="80" width="80" height="80" fill="${p.grid}" opacity=".05"/></pattern></defs><rect width="100%" height="100%" fill="${p.bg}"/><rect width="100%" height="100%" fill="url(#${id})"/>`
const TAG = 'Aprende ajedrez con IA'
const SUB = 'Lecciones, táctica y partidas contra una IA.'
function wide(w, h, p = dark) {
  const s = Math.min(w / 1200, h / 630), tx = (w - 1200 * s) / 2, ty = (h - 630 * s) / 2
  return svg(w, h, board(p, 'b') + `<g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s.toFixed(4)})"><g transform="translate(110 150) scale(3.3)">${queen(p.body, p.line, p.node)}</g>${WM(p.name, 150, 470, 330)}${text(TAG, 'sg500', 42, 474, 410, p.tag)}${text(SUB, 'in400', 30, 474, 470, p.sub)}</g>`)
}
function tall(w, h, p = dark) {
  const s = w / 1080, H = h / s, y0 = (H - 700) / 2
  return svg(w, h, board(p, 'b') + `<g transform="scale(${s.toFixed(4)})"><g transform="translate(330 ${(y0 - 63).toFixed(1)}) scale(4.2)">${queen(p.body, p.line, p.node)}</g>${WM(p.name, 170, 540, y0 + 520, { anchor: 'middle' })}${text(TAG, 'sg500', 52, 540, y0 + 610, p.tag, { anchor: 'middle' })}${text(SUB, 'in400', 32, 540, y0 + 672, p.sub, { anchor: 'middle' })}</g>`)
}
add('social/og-image.svg', wide(1200, 630))
add('social/og-image-light.svg', wide(1200, 630, light))
add('social/github-social-preview.svg', wide(1280, 640))
add('social/twitter-header.svg', wide(1500, 500))
add('social/linkedin-banner.svg', wide(1584, 396))
add('social/youtube-banner.svg', wide(2560, 1440))
add('social/readme-banner.svg', wide(1280, 320))
add('social/instagram-post.svg', tall(1080, 1080))
add('social/instagram-story.svg', tall(1080, 1920))
add('social/avatar.svg', svg(400, 400, `<rect width="400" height="400" fill="${C.ink}"/><g transform="translate(60 52) scale(2.8)">${queen(C.paper, C.ink, C.amber)}</g>`))
add('social/avatar-amber.svg', svg(400, 400, `<rect width="400" height="400" fill="${C.amber}"/><g transform="translate(60 52) scale(2.8)">${queen(C.ink, C.amber, C.amber)}</g>`))

// ---- patrones e ilustración ----
add('patterns/board-pattern.svg', svg(160, 160, `<rect width="160" height="160" fill="${C.ink}"/><rect width="80" height="80" fill="${C.paper}" opacity=".05"/><rect x="80" y="80" width="80" height="80" fill="${C.paper}" opacity=".05"/>`))
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)
const NP = Array.from({ length: 70 }, () => [Math.round(rnd() * 1920), Math.round(rnd() * 1080)])
let lines = '', dots = ''
NP.forEach((a, i) => { NP.slice(i + 1).forEach((b) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < 260) lines += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" opacity="${(0.22 * (1 - d / 260)).toFixed(3)}"/>` }); dots += `<circle cx="${a[0]}" cy="${a[1]}" r="${i % 9 === 0 ? 6 : 3.5}" fill="${i % 9 === 0 ? C.amber : C.paper}" opacity="${i % 9 === 0 ? 0.9 : 0.3}"/>` })
add('patterns/network-hero.svg', svg(1920, 1080, `<defs><radialGradient id="g" cx="80%" cy="0%" r="70%"><stop offset="0" stop-color="${C.amber}" stop-opacity=".16"/><stop offset="1" stop-color="${C.amber}" stop-opacity="0"/></radialGradient></defs><rect width="1920" height="1080" fill="${C.ink}"/><rect width="1920" height="1080" fill="url(#g)"/><g stroke="${C.amber}" stroke-width="1.5">${lines}</g>${dots}`))
add('patterns/loader.svg', svg(100, 100, `<g fill="${C.paper}">${BODY}</g>${net(C.ink)}` + PTS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i < 3 ? 4 : 3.2}" fill="${C.amber}"><animate attributeName="opacity" values=".2;1;.2" dur="1.6s" begin="${(i * 0.2).toFixed(1)}s" repeatCount="indefinite"/></circle>`).join('')).replace('<svg ', '<svg style="background:' + C.ink + '" '))
add('patterns/empty-state.svg', svg(320, 240, `<rect width="320" height="240" rx="16" fill="${mix(C.ink, C.paper, 0.06)}"/><g opacity=".5" transform="translate(100 30) scale(1.2)">${queen(C.stone, mix(C.ink, C.paper, 0.06), C.amber)}</g>${text('Todavía no hay partidas', 'sg500', 20, 160, 196, C.paper, { anchor: 'middle' })}${text('Juega una para verla aquí', 'in400', 14, 160, 220, C.stone, { anchor: 'middle' })}`))

// ---- tokens ----
const T = {
  'ink-950': mix(C.ink, '#000000', 0.35), 'ink-900': C.ink, 'ink-800': mix(C.ink, C.paper, 0.06), 'ink-700': mix(C.ink, C.paper, 0.12),
  'ink-600': mix(C.ink, C.paper, 0.2), 'ink-500': mix(C.ink, C.paper, 0.35),
  'amber-300': mix(C.amber, '#ffffff', 0.4), 'amber-400': mix(C.amber, '#ffffff', 0.2), 'amber-500': C.amber,
  'amber-600': mix(C.amber, '#000000', 0.18), 'amber-700': mix(C.amber, '#000000', 0.38),
  'paper-50': mix(C.paper, '#ffffff', 0.5), 'paper-100': C.paper, 'paper-300': mix(C.paper, C.ink, 0.15), 'stone-500': C.stone,
  success: '#3ecf8e', warning: '#f5a524', danger: '#ef5b5b', info: '#5aa9ff',
}
const mutedLight = mix(C.stone, C.ink, 0.45)
add('tokens/tokens.css', `/* Shatria — tokens de marca (Ámbar). Generado por brand/build.mjs */
:root {
${Object.entries(T).map(([n, v]) => `  --shatria-${n}: ${v};`).join('\n')}

  /* Semánticos — tema oscuro (por defecto) */
  --shatria-bg: var(--shatria-ink-900);
  --shatria-surface: var(--shatria-ink-800);
  --shatria-surface-raised: var(--shatria-ink-700);
  --shatria-border: var(--shatria-ink-600);
  --shatria-text: var(--shatria-paper-100);
  --shatria-text-muted: var(--shatria-stone-500);
  --shatria-primary: var(--shatria-amber-500);
  --shatria-primary-hover: var(--shatria-amber-400);
  --shatria-on-primary: var(--shatria-ink-900);

  --shatria-font-display: 'Space Grotesk', Inter, system-ui, sans-serif;
  --shatria-font-body: Inter, system-ui, sans-serif;
  --shatria-font-mono: 'JetBrains Mono', ui-monospace, Consolas, monospace;

  --shatria-radius-sm: 6px; --shatria-radius-md: 10px; --shatria-radius-lg: 16px; --shatria-radius-pill: 999px;
  --shatria-shadow-sm: 0 1px 2px rgb(0 0 0 / .35);
  --shatria-shadow-md: 0 8px 24px rgb(0 0 0 / .35);
  --shatria-ease: cubic-bezier(.2, .7, .2, 1);
  --shatria-dur-fast: 120ms; --shatria-dur-base: 220ms; --shatria-dur-slow: 420ms;
}
[data-theme="light"], .light {
  --shatria-bg: var(--shatria-paper-50);
  --shatria-surface: #ffffff;
  --shatria-surface-raised: var(--shatria-paper-100);
  --shatria-border: var(--shatria-paper-300);
  --shatria-text: var(--shatria-ink-900);
  --shatria-text-muted: ${mutedLight};
  --shatria-primary: var(--shatria-amber-500);
  --shatria-primary-hover: var(--shatria-amber-600);
  --shatria-on-primary: var(--shatria-ink-900);
  --shatria-shadow-sm: 0 1px 2px rgb(28 26 23 / .12);
  --shatria-shadow-md: 0 8px 24px rgb(28 26 23 / .14);
}
`)
add('tokens/tokens.json', JSON.stringify({ name: 'Shatria', palette: 'ámbar', colors: T, fonts: { display: 'Space Grotesk', body: 'Inter', mono: 'JetBrains Mono' } }, null, 2) + '\n')
add('tokens/tailwind-theme.css', `/* Tailwind v4: @import "../brand/tokens/tailwind-theme.css"; → utilidades bg-ink-900, text-amber-500, font-display… */
@theme {
${Object.entries(T).filter(([n]) => /^(ink|amber|paper|stone)/.test(n)).map(([n, v]) => `  --color-${n}: ${v};`).join('\n')}
  --font-display: 'Space Grotesk', Inter, system-ui, sans-serif;
  --font-sans: Inter, system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, Consolas, monospace;
}
`)
add('tokens/heroui-theme.css', `/* HeroUI v3: importar DESPUÉS de "@heroui/react/styles". Shatria Ámbar para tema oscuro (.dark) y claro (.light). */
:root {
  --accent: ${C.amber};
  --accent-foreground: ${C.ink};
  --radius: 0.625rem;
}
.dark, [data-theme="dark"] {
  --background: ${T['ink-900']};
  --foreground: ${C.paper};
  --surface: ${T['ink-800']};
  --surface-secondary: ${T['ink-700']};
  --surface-tertiary: ${T['ink-600']};
  --overlay: ${T['ink-700']};
  --muted: ${C.stone};
  --default: ${T['ink-700']};
  --default-foreground: ${C.paper};
  --field-background: ${T['ink-700']};
  --field-foreground: ${C.paper};
  --segment: ${T['ink-600']};
  --segment-foreground: ${C.paper};
  --border: ${T['ink-600']};
  --separator: ${T['ink-700']};
  --focus: ${C.amber};
  --link: ${T['amber-400']};
  --success: ${T.success}; --warning: ${T.warning}; --danger: ${T.danger};
}
.light, [data-theme="light"] {
  --background: ${T['paper-50']};
  --foreground: ${C.ink};
  --surface: #ffffff;
  --surface-secondary: ${T['paper-100']};
  --surface-tertiary: ${mix(C.paper, T['paper-300'], 0.5)};
  --overlay: #ffffff;
  --muted: ${mutedLight};
  --default: ${mix(C.paper, T['paper-300'], 0.35)};
  --default-foreground: ${C.ink};
  --field-background: #ffffff;
  --field-foreground: ${C.ink};
  --field-border: ${T['paper-300']};
  --segment: #ffffff;
  --segment-foreground: ${C.ink};
  --border: ${T['paper-300']};
  --separator: ${mix(C.paper, T['paper-300'], 0.6)};
  --focus: ${T['amber-600']};
  --link: ${T['amber-700']};
  --accent-soft-foreground: #7a4d06;
  --warning: #b87a00;
}
`)
add('tokens/app-theme.css', files['tokens/tokens.css'] + '\n' + files['tokens/heroui-theme.css'] + `\n@theme {\n  --font-sans: Inter, system-ui, sans-serif;\n  --font-display: 'Space Grotesk', Inter, system-ui, sans-serif;\n  --font-mono: 'JetBrains Mono', ui-monospace, Consolas, monospace;\n}\n`)

// ---- escritura ----
for (const [p, s] of Object.entries(files)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), s) }
mkdirSync(join(root, 'guide'), { recursive: true })
const gd = guide(files, T, { C, measure })
const pre = '<!doctype html>\n<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
writeFileSync(join(root, 'guide/index.html'), pre + gd.head + '</head><body>' + gd.body + '</body></html>\n')
writeFileSync(join(root, 'guide/artifact.html'), gd.head + '\n' + gd.body + '\n') // sin doctype: para publicar como Artifact
writeFileSync(join(root, 'files.json'), JSON.stringify(Object.keys(files), null, 2) + '\n')
console.log(Object.keys(files).length, 'archivos')
// copia el tema a la app (si existe)
try { writeFileSync(join(root, '../apps/web/src/app/styles/brand.css'), '/* Generado por brand/build.mjs (tokens/app-theme.css). No editar a mano. */\n' + files['tokens/app-theme.css']) } catch { /* app ausente */ }
