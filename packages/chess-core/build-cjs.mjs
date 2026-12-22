/**
 * build-cjs.mjs — Emit a CommonJS copy of the rules engine into cjs/.
 *
 * The client and the tests import the engine as ESM. The NestJS API compiles
 * to CommonJS and loads it with require(), which some Node runtimes refuse for
 * ESM files (ERR_REQUIRE_ESM). The package's "exports" map sends require() to
 * these .cjs files, so the API works on any Node version.
 *
 * Run with: node build-cjs.mjs
 */
import { build } from 'esbuild';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const entries = (await readdir(root))
  .filter(name => name.endsWith('.js'))
  .map(name => path.join(root, name));

await build({
  entryPoints: entries,
  outdir: path.join(root, 'cjs'),
  outExtension: { '.js': '.cjs' },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node22',
  logLevel: 'warning',
});

console.log(`[chess-core] wrote ${entries.length} CommonJS modules to packages/chess-core/cjs`);
