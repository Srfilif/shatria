// Genera la guía de marca (HTML autocontenido). La usa build.mjs.
export function guide(files, T, { C, measure }) {
  const uri = (p) => 'data:image/svg+xml;base64,' + Buffer.from(files[p]).toString('base64')
  const img = (p, alt, w) => `<img src="${uri(p)}" alt="${alt}" ${w ? `style="width:${w}"` : ''}>`
  const tile = (bg, p, alt, cap, w = '70%') => `<figure><div class="tile" style="background:${bg}">${img(p, alt, w)}</div><figcaption>${cap}<code>${p}</code></figcaption></figure>`
  const wide = (p, alt, cap) => `<figure><div class="shot">${img(p, alt)}</div><figcaption>${cap}<code>${p}</code></figcaption></figure>`
  const lum = (h) => { const v = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] }
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')
  const level = (r) => (r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'Solo texto grande' : 'No usar')
  const pairs = [[C.paper, C.ink, 'Texto claro sobre base'], [C.amber, C.ink, 'Ámbar sobre base'], [C.ink, C.amber, 'Base sobre ámbar (botón)'], [C.stone, C.ink, 'Texto de apoyo sobre base'], [C.ink, C.paper, 'Base sobre claro'], ['#8f5a05', C.paper, 'Ámbar oscuro sobre claro (texto)']]
  const sw = [['Ink', 'Base', C.ink, C.paper, 'Fondo de la app, iconos, textos sobre claro'], ['Amber', 'Acento', C.amber, C.ink, 'Acciones, nodos del logo, foco'], ['Paper', 'Claro', C.paper, C.ink, 'Texto sobre oscuro, tema claro'], ['Stone', 'Apoyo', C.stone, C.ink, 'Texto secundario, bordes, metadatos']]
  const ramp = ['ink-950', 'ink-900', 'ink-800', 'ink-700', 'ink-600', 'ink-500', 'amber-300', 'amber-400', 'amber-500', 'amber-600', 'amber-700', 'paper-100', 'paper-300']
  const wmW = Math.round(measure('shatria', 'sg700', 100, -0.02))
  const groups = [['logo/', 'Logos: marca, lockups y wordmark en 5 versiones (color, sobre oscuro, negro, blanco, ámbar). Texto en curvas.'], ['icons/', 'Favicon, icono de app, maskable, Android adaptive, Safari, manifest.'], ['social/', 'Banners y perfiles: OG, GitHub, X, LinkedIn, YouTube, Instagram, README, avatares.'], ['patterns/', 'Fondo de tablero, red neuronal, loader animado, estado vacío.'], ['tokens/', 'CSS, JSON, Tailwind v4 y tema HeroUI v3.']]

  const head = `<title>Shatria Brand Kit</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400&family=Space+Grotesk:wght@500;700&display=swap">
<style>
/* Layout: nav sticky, hero oscuro con red, secciones apiladas de 1040px, rejillas de figuras */
:root{--bg:#f7f1e6;--fg:#1c1a17;--mut:#645d4e;--line:#ddd3bf;--card:#fffdf8;--acc:#8f5a05}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#141311;--fg:#f7f1e6;--mut:#a39b88;--line:#2e2b26;--card:#1c1a17;--acc:#ffb22e;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#141311;--fg:#f7f1e6;--mut:#a39b88;--line:#2e2b26;--card:#1c1a17;--acc:#ffb22e;color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 Inter,system-ui,sans-serif;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
body::before{content:"";position:fixed;inset:0 0 auto;height:env(safe-area-inset-top,0px);background:var(--bg);z-index:10}
.nav{position:sticky;top:env(safe-area-inset-top,0px);z-index:5;background:var(--bg);border-bottom:1px solid var(--line);margin:0 calc(-1*max(16px,env(safe-area-inset-left,0px)));padding:10px max(16px,env(safe-area-inset-left,0px));display:flex;gap:6px 18px;flex-wrap:wrap;align-items:center;font-size:.85rem}
.nav b{font:700 1rem "Space Grotesk",sans-serif;margin-right:auto}.nav a{color:var(--mut);text-decoration:none}.nav a:hover{color:var(--fg)}
a:focus-visible{outline:2px solid var(--acc);outline-offset:3px}
.hero{margin:0 calc(-1*max(16px,env(safe-area-inset-left,0px)));background:#1c1a17 url("${uri('patterns/network-hero.svg')}") center/cover;color:#f7f1e6;padding:72px max(16px,env(safe-area-inset-left,0px))}
.hero>div{max-width:1040px;margin:auto}.hero img{width:min(420px,80%);display:block;margin-bottom:28px}
.hero p{font:500 clamp(1.3rem,3vw,1.9rem)/1.3 "Space Grotesk",sans-serif;margin:0;max-width:24ch;color:#ffb22e}
.hero small{display:block;margin-top:14px;color:#a39b88;max-width:56ch}
main{max-width:1040px;margin:auto;display:flex;flex-direction:column;gap:64px;padding-block:56px}
h2{font:700 1.7rem "Space Grotesk",sans-serif;margin:0 0 6px;letter-spacing:-.01em}
h2+p{color:var(--mut);max-width:64ch;margin:0 0 22px}
h3{font:600 1rem Inter;margin:0 0 8px}
.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}
.g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px}
figure{margin:0;min-width:0}figcaption{font-size:.82rem;color:var(--mut);margin-top:8px;display:flex;flex-direction:column;gap:2px}
code,pre{font-family:"JetBrains Mono",monospace;font-size:.78rem}figcaption code{color:var(--acc);overflow-wrap:anywhere}
.tile{border-radius:12px;min-height:170px;display:flex;align-items:center;justify-content:center;padding:22px;border:1px solid var(--line)}
.tile img{max-width:100%;height:auto;display:block}
.shot{border-radius:12px;overflow:hidden;border:1px solid var(--line)}.shot img{width:100%;height:auto;display:block}
.sw{border-radius:12px;padding:64px 14px 14px;font:13px "JetBrains Mono",monospace;border:1px solid var(--line)}
.sw b{display:block;font:600 15px Inter}.sw span{display:block;font:12px Inter;opacity:.85;margin-top:8px}
.ramp{display:flex;border-radius:10px;overflow:hidden;border:1px solid var(--line);margin-top:14px}.ramp div{flex:1;height:48px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px;min-width:0}
.tw{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:10px}
table{border-collapse:collapse;width:100%;font-size:.88rem}td,th{text-align:left;padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--mut);font-weight:500}
tr:last-child td{border:0}td:first-child{font-family:"JetBrains Mono",monospace;font-size:.78rem;overflow-wrap:anywhere}
ul{margin:0;padding-left:1.1em;color:var(--mut)}li{margin:5px 0}.do li::marker{content:"✓  ";color:#3ecf8e}.dont li::marker{content:"✕  ";color:#ef5b5b}
pre{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px;overflow-x:auto;margin:0;line-height:1.55}
.sizes{display:flex;gap:28px;align-items:flex-end;flex-wrap:wrap}.sizes div{text-align:center;font-size:.75rem;color:#645d4e}
.clear{position:relative;display:inline-block;padding:46px;background:repeating-linear-gradient(45deg,rgb(255 178 46 / .14) 0 6px,transparent 6px 12px);border:1px dashed #ffb22e;border-radius:8px}
.clear img{display:block;background:#f7f1e6;width:220px}
.ui{background:#1c1a17;color:#f7f1e6;border-radius:14px;padding:22px;display:flex;flex-direction:column;gap:14px}
.ui .row{display:flex;align-items:center;gap:10px}.ui .row b{font:700 1.2rem "Space Grotesk",sans-serif}
.ui .c{background:#2c2925;border:1px solid #3f3b34;border-radius:12px;padding:14px}.ui .c small{color:#8f8672;display:block;margin:4px 0 10px}
.ui .t{display:inline-block;font:12px "JetBrains Mono",monospace;padding:2px 8px;border-radius:6px;background:#ffb22e;color:#1c1a17}
.ui button{align-self:flex-start;border:0;border-radius:10px;padding:10px 18px;font:600 .95rem Inter;background:#ffb22e;color:#1c1a17}
.ui button.s{background:#2c2925;color:#f7f1e6;border:1px solid #3f3b34}
</style>`

  const body = `<nav class="nav"><b>shatria</b><a href="#logo">Logo</a><a href="#color">Color</a><a href="#tipografia">Tipografía</a><a href="#iconos">Iconos</a><a href="#social">Social</a><a href="#patrones">Patrones</a><a href="#uso">Uso</a><a href="#archivos">Archivos</a></nav>
<header class="hero"><div>${img('logo/shatria-lockup-horizontal-on-dark.svg', 'Shatria')}<p>Aprende ajedrez con IA.</p><small>Guía de marca. Una dama de ajedrez hecha red neuronal: las puntas de la corona y el cuerpo son nodos que la IA evalúa.</small></div></header>
<main>
<section id="logo"><h2>Logo</h2><p>La marca es la dama neural. El nombre va siempre en minúsculas: <b>shatria</b>. Todos los textos están convertidos a curvas, así que los SVG se ven igual sin instalar fuentes.</p>
<div class="g">${tile(C.paper, 'logo/shatria-lockup-horizontal.svg', 'Lockup horizontal', 'Lockup horizontal · fondo claro')}${tile(C.ink, 'logo/shatria-lockup-horizontal-on-dark.svg', 'Lockup horizontal sobre oscuro', 'Lockup horizontal · fondo oscuro (principal)')}${tile(C.ink, 'logo/shatria-lockup-stacked-on-dark.svg', 'Lockup vertical', 'Lockup vertical', '55%')}${tile(C.amber, 'logo/shatria-lockup-stacked-black.svg', 'Lockup vertical negro', 'Una tinta sobre ámbar', '55%')}</div>
<div class="g" style="margin-top:14px">${tile(C.paper, 'logo/shatria-mark.svg', 'Marca', 'Marca · fondo claro', '90px')}${tile(C.ink, 'logo/shatria-mark-on-dark.svg', 'Marca sobre oscuro', 'Marca · fondo oscuro', '90px')}${tile(C.ink, 'logo/shatria-mark-amber.svg', 'Marca ámbar', 'Una tinta ámbar', '90px')}${tile('#d9d3c6', 'logo/shatria-mark-black.svg', 'Marca negra', 'Una tinta negra (sellos, impresión)', '90px')}${tile('#3a342b', 'logo/shatria-mark-white.svg', 'Marca blanca', 'Una tinta blanca (fotos)', '90px')}${tile(C.paper, 'logo/shatria-wordmark.svg', 'Wordmark', 'Solo el nombre', '70%')}</div></section>

<section><h2>Espacio y tamaño mínimo</h2><p>Deja libre alrededor la altura de la base de la dama (un sexto del alto de la marca). La marca sola no baja de 16 px y el lockup horizontal no baja de 96 px de ancho.</p>
<div class="g2"><div class="card"><span class="clear">${img('logo/shatria-lockup-horizontal.svg', 'Zona de respeto')}</span></div><div class="card" style="background:#f7f1e6;border-color:#ddd3bf"><div class="sizes" style="color:#645d4e">${[96, 48, 32, 16].map((s) => `<div>${img('logo/shatria-mark.svg', 'Marca ' + s, s + 'px')}<br>${s} px</div>`).join('')}<div>${img('logo/shatria-lockup-horizontal.svg', 'Lockup 96', '96px')}<br>96 px</div></div></div></div></section>

<section id="color"><h2>Color</h2><p>Una base cálida casi negra, un ámbar que marca lo importante y un papel claro. El ámbar siempre lleva texto en la base.</p>
<div class="g">${sw.map(([n, r, h, fg, d]) => `<div class="sw" style="background:${h};color:${fg}"><b>${n} · ${r}</b>${h.toUpperCase()} · rgb(${rgb(h)})<span>${d}</span></div>`).join('')}</div>
<div class="ramp">${ramp.map((k) => `<div style="background:${T[k]}" title="${k} ${T[k]}"></div>`).join('')}</div>
<div class="tw" style="margin-top:14px"><table><tr><th>Combinación</th><th>Contraste</th><th>Nivel</th></tr>${pairs.map(([f, b, n]) => { const r = cr(f, b); return `<tr><td style="font-family:Inter;font-size:.88rem">${n}</td><td>${r.toFixed(1)}:1</td><td style="font-family:Inter;font-size:.88rem">${level(r)}</td></tr>` }).join('')}</table></div>
<p style="margin-top:14px">Estados fijos, fuera de la paleta de marca: éxito <code>${T.success}</code>, aviso <code>${T.warning}</code>, error <code>${T.danger}</code>, info <code>${T.info}</code>.</p></section>

<section id="tipografia"><h2>Tipografía</h2><p>Space Grotesk para títulos y el nombre, Inter para texto y JetBrains Mono para notación y datos. Las tres son libres (SIL OFL) y están en Google Fonts.</p>
<div class="g2"><div class="card"><div style="font:700 clamp(2rem,5vw,2.8rem)/1.05 'Space Grotesk',sans-serif;letter-spacing:-.02em">Aprende ajedrez con IA</div><figcaption>Space Grotesk 700 · títulos · tracking −2%</figcaption><div style="font:500 1.4rem 'Space Grotesk',sans-serif;margin-top:18px;color:var(--acc)">Táctica, finales y aperturas</div><figcaption>Space Grotesk 500 · subtítulos</figcaption></div>
<div class="card"><div>Cada lección explica una idea y te deja practicarla en el tablero antes de seguir. Si fallas, la IA te muestra por qué.</div><figcaption>Inter 400 · texto 16/1.6</figcaption><div style="font-family:'JetBrains Mono',monospace;margin-top:18px">1. e4 e5 2. Nf3 Nc6 3. Bb5 &nbsp;<span style="color:var(--acc)">+0.35</span></div><figcaption>JetBrains Mono 400 · PGN y evaluación</figcaption></div></div>
<div class="tw" style="margin-top:14px"><table><tr><th>Nivel</th><th>Fuente</th><th>Tamaño / interlínea</th></tr><tr><td>Display</td><td style="font-family:Inter">Space Grotesk 700</td><td style="font-family:Inter">48–64 / 1.05</td></tr><tr><td>H1 · H2 · H3</td><td style="font-family:Inter">Space Grotesk 700</td><td style="font-family:Inter">32 · 24 · 20 / 1.2</td></tr><tr><td>Cuerpo · pequeño</td><td style="font-family:Inter">Inter 400</td><td style="font-family:Inter">16 · 14 / 1.6</td></tr><tr><td>Etiquetas</td><td style="font-family:Inter">Inter 600</td><td style="font-family:Inter">12–14 / 1.3</td></tr><tr><td>Notación</td><td style="font-family:Inter">JetBrains Mono 400</td><td style="font-family:Inter">13–14 / 1.5</td></tr></table></div></section>

<section id="iconos"><h2>Iconos de app</h2><p>Un set para web, PWA, iOS y Android. Para el maskable, la dama queda dentro del 80% central que no recortan los sistemas.</p>
<div class="g">${tile(C.paper, 'icons/app-icon.svg', 'Icono de app', 'Icono de app 512', '120px')}${tile(C.paper, 'icons/app-icon-maskable.svg', 'Icono maskable', 'Maskable (a sangre)', '120px')}${tile(C.paper, 'icons/favicon.svg', 'Favicon', 'Favicon (también .ico 16/32/48)', '64px')}${tile(C.paper, 'icons/android-adaptive-foreground.svg', 'Android adaptive', 'Android adaptive · primer plano', '120px')}</div>
<pre style="margin-top:14px">&lt;link rel="icon" href="/icons/favicon.svg" type="image/svg+xml"&gt;
&lt;link rel="icon" href="/icons/favicon.ico" sizes="48x48"&gt;
&lt;link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"&gt;
&lt;link rel="mask-icon" href="/icons/safari-pinned-tab.svg" color="${C.ink}"&gt;
&lt;link rel="manifest" href="/icons/manifest.webmanifest"&gt;
&lt;meta name="theme-color" content="${C.ink}"&gt;</pre></section>

<section id="social"><h2>Banners y redes</h2><p>Mismo sistema en cada formato: fondo tablero, dama, nombre y eslogan. Cada uno sale también en PNG listo para subir.</p>
<div class="g2">${wide('social/og-image.svg', 'Open Graph', 'Vista al compartir · 1200×630')}${wide('social/og-image-light.svg', 'Open Graph claro', 'Variante clara · 1200×630')}${wide('social/github-social-preview.svg', 'GitHub', 'GitHub social preview · 1280×640')}${wide('social/twitter-header.svg', 'X', 'Cabecera de X · 1500×500')}</div>
<div style="display:grid;gap:14px;margin-top:14px">${wide('social/linkedin-banner.svg', 'LinkedIn', 'LinkedIn · 1584×396')}${wide('social/readme-banner.svg', 'README', 'Banner del README · 1280×320')}</div>
<div class="g" style="margin-top:14px">${wide('social/instagram-post.svg', 'Instagram', 'Instagram post · 1080×1080')}${wide('social/instagram-story.svg', 'Story', 'Story / Reels · 1080×1920')}<div style="display:grid;gap:14px;align-content:start">${tile(C.ink, 'social/avatar.svg', 'Avatar', 'Avatar · 400×400', '150px')}${tile(C.ink, 'social/avatar-amber.svg', 'Avatar ámbar', 'Avatar ámbar · 400×400', '150px')}</div></div>
<div style="margin-top:14px">${wide('social/youtube-banner.svg', 'YouTube', 'YouTube · 2560×1440 (zona segura central 1546×423)')}</div></section>

<section id="patrones"><h2>Patrones y piezas de interfaz</h2><p>Fondos y estados que mantienen la identidad dentro de la app.</p>
<div class="g">${wide('patterns/network-hero.svg', 'Red neuronal', 'Fondo hero · 1920×1080')}${tile(C.ink, 'patterns/board-pattern.svg', 'Tablero', 'Tablero repetible · 160×160', '60%')}${tile(C.ink, 'patterns/loader.svg', 'Loader', 'Loader animado (nodos que pulsan)', '90px')}${tile(C.ink, 'patterns/empty-state.svg', 'Estado vacío', 'Estado vacío', '85%')}</div>
<div class="g2" style="margin-top:14px"><div class="ui"><div class="row">${img('logo/shatria-mark-on-dark.svg', 'Shatria', '30px')}<b>shatria</b></div><div class="c"><b>Lección 3 · Mate de pasillo</b><small>12 min · Principiante</small><span class="t">+40 XP</span></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button>Continuar lección</button><button class="s">Ver más tarde</button></div></div>
<div class="card"><h3>Botones</h3><p style="color:var(--mut);margin:0">Primario: fondo ámbar y texto ink. Secundario: superficie ink-700 con borde ink-600. Radio 10 px. Foco con anillo ámbar de 2 px.</p></div></div></section>

<section id="uso"><h2>Uso correcto</h2><p>Reglas cortas para mantener la marca consistente.</p>
<div class="g2"><div class="card do"><h3>Haz</h3><ul><li>Usa la versión sobre oscuro como principal.</li><li>Usa una tinta (negro, blanco o ámbar) si el fondo es una foto o un sello.</li><li>Pon el texto sobre ámbar siempre en ink.</li><li>Escribe el nombre como <b>shatria</b>.</li><li>Usa el ámbar con medida: una acción principal por pantalla.</li></ul></div>
<div class="card dont"><h3>No hagas</h3><ul><li>No estires, gires ni añadas sombras o degradados al logo.</li><li>No cambies los colores de la marca.</li><li>No pongas la versión de color sobre fondos que no sean paper o ink.</li><li>No uses mayúsculas en el nombre.</li><li>No uses el ámbar como fondo de párrafos largos.</li></ul></div></div>
<div class="card" style="margin-top:14px"><h3>Voz</h3><p style="margin:0;color:var(--mut)">Claro, directo y cercano. Habla de aprender, entrenar y pensar. Explica la IA con ejemplos, sin jerga. Eslogan: <b style="color:var(--fg)">Aprende ajedrez con IA.</b> Descripción corta: <i>Lecciones, táctica y partidas contra una IA.</i></p></div>
<div class="card" style="margin-top:14px"><h3>Usar los tokens</h3><pre>/* CSS */
@import "brand/tokens/tokens.css";
.card { background: var(--shatria-surface); color: var(--shatria-text); border: 1px solid var(--shatria-border); }
.cta  { background: var(--shatria-primary); color: var(--shatria-on-primary); }

/* Tailwind v4 */
@import "../../../brand/tokens/tailwind-theme.css";   /* bg-ink-900 text-amber-500 font-display */

/* HeroUI v3 (después de @heroui/react/styles) */
@import "../../../brand/tokens/heroui-theme.css";</pre></div></section>

<section id="archivos"><h2>Archivos</h2><p>Todo vive en <code>brand/</code>. Los SVG se regeneran con <code>node brand/build.mjs</code> y los PNG con <code>node brand/render.mjs</code>.</p>
<div class="tw"><table><tr><th>Carpeta</th><th>Contenido</th><th>Archivos</th></tr>${groups.map(([g, d]) => `<tr><td>${g}</td><td style="font-family:Inter;font-size:.88rem">${d}</td><td>${Object.keys(files).filter((p) => p.startsWith(g)).length}</td></tr>`).join('')}<tr><td>png/</td><td style="font-family:Inter;font-size:.88rem">Versión PNG de logos, iconos y banners (y favicon.ico).</td><td>render.mjs</td></tr></table></div></section>
</main>`
  return { head, body }
}
