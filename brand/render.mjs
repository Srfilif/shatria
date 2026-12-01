// Renderiza los SVG a PNG con Edge/Chrome headless y arma favicon.ico. Uso: node brand/render.mjs
// Variable EDGE para indicar el ejecutable (por defecto Edge de Windows).
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { dirname, join, basename } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'

const root = dirname(fileURLToPath(import.meta.url))
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const files = JSON.parse(readFileSync(join(root, 'files.json'), 'utf8')).filter((f) => f.endsWith('.svg'))
const dims = (f) => { const s = readFileSync(join(root, f), 'utf8'); return [+s.match(/ width="(\d+)"/)[1], +s.match(/ height="(\d+)"/)[1]] }

const jobs = [] // { src, out, w, h }
const job = (src, out, w, h) => jobs.push({ src, out, w, h })
for (const f of files.filter((x) => x.startsWith('logo/'))) { const [w, h] = dims(f); const k = (/mark/.test(f) ? 1024 : 1600) / w; job(f, `png/${f.replace('.svg', '.png')}`, Math.round(w * k), Math.round(h * k)) }
for (const s of [16, 32, 48, 64, 128, 180, 192, 256, 384, 512, 1024]) if (s !== 180) job('icons/app-icon.svg', `png/icons/icon-${s}.png`, s, s)
for (const s of [192, 512]) job('icons/app-icon-maskable.svg', `png/icons/maskable-${s}.png`, s, s)
job('icons/app-icon-maskable.svg', 'png/icons/apple-touch-icon.png', 180, 180)
for (const s of [16, 32, 48]) job('icons/favicon.svg', `png/icons/favicon-${s}.png`, s, s)
for (const f of files.filter((x) => x.startsWith('social/'))) { const [w, h] = dims(f); job(f, `png/${f.replace('.svg', '.png')}`, w, h) }
job('patterns/network-hero.svg', 'png/patterns/network-hero.png', 1920, 1080)

const tmp = mkdtempSync(join(tmpdir(), 'shatria-'))
const run = (j, n) => new Promise((res, rej) => {
  const html = join(tmp, `${n}.html`)
  writeFileSync(html, `<html><body style="margin:0;background:transparent"><img src="${pathToFileURL(join(root, j.src))}" style="display:block;width:${j.w}px;height:${j.h}px"></body></html>`)
  mkdirSync(dirname(join(root, j.out)), { recursive: true })
  execFile(EDGE, ['--headless', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${join(tmp, 'p' + n)}`, '--default-background-color=00000000', `--window-size=${j.w},${j.h}`, '--virtual-time-budget=2000', `--screenshot=${join(root, j.out)}`, pathToFileURL(html).href], (e) => (e ? rej(e) : res()))
})
let i = 0
await Promise.all(Array.from({ length: 4 }, async (_, w) => { while (i < jobs.length) { const n = i++; await run(jobs[n], n) } }))

// favicon.ico con PNG 16/32/48 incrustados
const pngs = [16, 32, 48].map((s) => readFileSync(join(root, `png/icons/favicon-${s}.png`)))
const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4)
let off = 6 + 16 * pngs.length
const ents = pngs.map((p, k) => { const e = Buffer.alloc(16), s = [16, 32, 48][k]; e[0] = s; e[1] = s; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(p.length, 8); e.writeUInt32LE(off, 12); off += p.length; return e })
writeFileSync(join(root, 'icons/favicon.ico'), Buffer.concat([head, ...ents, ...pngs]))
// los PNG de iconos de app/manifest viven junto al manifest
for (const f of ['icon-192', 'icon-512', 'maskable-192', 'maskable-512', 'apple-touch-icon']) writeFileSync(join(root, `icons/${f}.png`), readFileSync(join(root, `png/icons/${f}.png`)))
rmSync(tmp, { recursive: true, force: true })
console.log(jobs.length, 'PNG + favicon.ico')
