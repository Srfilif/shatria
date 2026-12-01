/**
 * `prisma db push` wrapper. Reads apps/api/.env, requires DATABASE_URL and
 * passes --force-reset when --reset is given (this drops the schema data).
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const envFile = path.resolve('.env');
if (fs.existsSync(envFile)) {
  try {
    process.loadEnvFile(envFile);
  } catch {
    // A malformed .env is reported when Prisma connects.
  }
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error(
    '[db] DATABASE_URL is required. Copy apps/api/.env.example to apps/api/.env and point it at PostgreSQL.',
  );
  process.exit(1);
}

const reset = process.argv.includes('--reset');
const args = ['db', 'push', '--skip-generate'];
if (reset) args.push('--force-reset');

execSync(`pnpm exec prisma ${args.join(' ')}`, {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: url },
  cwd: process.cwd(),
});
