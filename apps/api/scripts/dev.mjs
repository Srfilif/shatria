/**
 * Development launcher: prisma generate → db push → API with auto-reload.
 *
 * Two things used to break `pnpm dev` on Windows when an API was already
 * running (or a previous run was left open):
 *  1. `prisma generate` cannot replace the query-engine DLL while another
 *     process has it loaded (EPERM). The client generated earlier is still
 *     valid, so this is a warning, not a failure.
 *  2. The port was taken, which surfaced as an unreadable stack trace. Now it
 *     is reported in one clear line.
 */
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const envFile = path.resolve('.env');
if (fs.existsSync(envFile)) {
  try {
    process.loadEnvFile(envFile);
  } catch {
    // A malformed .env is reported when Prisma connects.
  }
}

const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);
// Checked first, before generate/db push touch files the running API watches.
// A connection attempt is the reliable test: binding a probe socket can succeed
// on Windows even while the port is taken on another address family.
const tryConnect = host =>
  new Promise(resolve => {
    const socket = net.connect({ port, host });
    socket.setTimeout(700);
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('timeout', () => (socket.destroy(), resolve(false)));
    socket.once('error', () => resolve(false));
  });
const free = !(await Promise.all([tryConnect('127.0.0.1'), tryConnect('::1')])).some(Boolean);
if (!free) {
  console.error(
    `[dev] Port ${port} is already in use. Another API (or an old "pnpm dev") is still running.\n` +
      `[dev] Stop it, or start this one on another port:  PORT=4001 pnpm dev`,
  );
  process.exit(1);
}

function run(command) {
  return execSync(command, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
}

try {
  process.stdout.write(run('pnpm exec prisma generate'));
} catch (error) {
  const output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
  if (/EPERM|EBUSY/.test(output)) {
    console.warn(
      '[dev] Prisma could not refresh its client: another process is using it (is the API already running?).\n' +
        '[dev] Continuing with the existing client. If you changed prisma/schema.prisma, stop the other process and run again.',
    );
  } else {
    process.stderr.write(output);
    process.exit(1);
  }
}

try {
  execSync('node scripts/db-push.mjs', { stdio: 'inherit' });
} catch {
  process.exit(1);
}

const child = spawn(process.execPath, ['--watch', '--require', 'ts-node/register', 'src/main.ts'], { stdio: 'inherit' });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', code => process.exit(code ?? 0));
