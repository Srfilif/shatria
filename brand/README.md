# Shatria — Kit de marca (Ámbar)

Identidad definitiva de Shatria, la app para aprender ajedrez con IA.
Guía visual: abre `brand/guide/index.html`.

**Concepto:** una dama de ajedrez hecha red neuronal. Las puntas de la corona y el cuerpo son nodos que la IA evalúa.
**Eslogan:** Aprende ajedrez con IA. **Nombre:** siempre en minúsculas, *shatria*.

## Regenerar
```
node brand/build.mjs     # SVG, tokens, manifest y guía
node brand/render.mjs    # PNG + favicon.ico (necesita Edge o Chrome; variable EDGE para la ruta)
```
Los textos de los logos y banners están convertidos a curvas (Space Grotesk e Inter, SIL OFL; contornos en `src/glyphs.json`). Los SVG no necesitan fuentes instaladas.

## Estructura
| Carpeta | Contenido |
|---|---|
| `logo/` | Marca, lockup horizontal, lockup vertical y wordmark en 5 versiones: color, `-on-dark`, `-black`, `-white`, `-amber` |
| `icons/` | `favicon.svg/.ico`, `app-icon`, `app-icon-maskable`, Android adaptive, Safari pinned, `manifest.webmanifest`, PNG 192/512 |
| `social/` | OG 1200×630 (oscuro y claro), GitHub 1280×640, X 1500×500, LinkedIn 1584×396, YouTube 2560×1440, README 1280×320, Instagram 1080×1080 y 1080×1920, avatares |
| `patterns/` | Tablero repetible, red neuronal para hero, loader animado, estado vacío |
| `tokens/` | `tokens.css`, `tokens.json`, `tailwind-theme.css` (Tailwind v4), `heroui-theme.css` (HeroUI v3) |
| `png/` | Versión PNG de logos, iconos y banners |
| `guide/` | Guía de marca en HTML (`index.html`) |
| `archive/lima/` | Paleta Lima descartada, por si se reutiliza |

## Color
| Rol | Token | Hex |
|---|---|---|
| Base | `ink-900` | `#1c1a17` |
| Acento | `amber-500` | `#ffb22e` |
| Claro | `paper-100` | `#f7f1e6` |
| Apoyo | `stone-500` | `#8f8672` |

Texto sobre ámbar siempre en `ink-900` (contraste alto). Texto de ámbar sobre claro: `#8f5a05`. Estados fijos: éxito `#3ecf8e`, aviso `#f5a524`, error `#ef5b5b`, info `#5aa9ff`.

## Tipografía
Space Grotesk 700/500 (títulos y nombre), Inter 400/500/600 (texto), JetBrains Mono 400 (notación y datos).

## Logo
- Versión principal: `lockup-horizontal-on-dark` sobre `ink`.
- Zona de respeto: un sexto del alto de la marca. Mínimo: marca 16 px, lockup 96 px de ancho.
- Fondo foto o sello: usa `-black`, `-white` o `-amber`.
- No estirar, girar, añadir sombras ni cambiar colores.

## Usar en la app
```css
@import "../../../brand/tokens/tokens.css";        /* variables --shatria-* */
@import "../../../brand/tokens/tailwind-theme.css"; /* bg-ink-900, text-amber-500, font-display */
@import "../../../brand/tokens/heroui-theme.css";   /* después de @heroui/react/styles */
```
La app ya usa la marca: iconos y manifest en `apps/web/public/`, y el tema claro/oscuro en `apps/web/src/app/styles/brand.css` (lo genera `node brand/build.mjs` desde `tokens/app-theme.css`; no editar a mano). El logo vive en `apps/web/src/app/layout/BrandMark.jsx`.

## Voz
Claro, directo y cercano. Habla de aprender, entrenar y pensar. Explica la IA con ejemplos, sin jerga.
