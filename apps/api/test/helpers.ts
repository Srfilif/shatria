import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_TEST_URL = 'postgresql://postgres:postgres@127.0.0.1:5432/chess_ai_lab_test';

export interface TestDatabase {
  url: string;
  schema: string;
}

function loadEnv(): void {
  const envFile = path.resolve('.env');
  if (!fs.existsSync(envFile)) return;
  try {
    process.loadEnvFile(envFile);
  } catch {
    // Tests still work with TEST_DATABASE_URL when .env is malformed.
  }
}

function baseTestUrl(): string {
  loadEnv();
  return process.env.TEST_DATABASE_URL || DEFAULT_TEST_URL;
}

/**
 * Create an isolated PostgreSQL schema with the Prisma schema applied. The
 * schema is dropped after the test file finishes, so tests never touch the
 * development tables.
 */
export async function createTestDatabase(prefix: string): Promise<TestDatabase> {
  const base = baseTestUrl();
  const schema = `${prefix}_${process.pid}_${Date.now()}`
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_');
  const url = new URL(base);
  url.searchParams.set('schema', schema);

  const admin = new PrismaClient({ datasourceUrl: base });
  try {
    await admin.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
  } finally {
    await admin.$disconnect();
  }

  execFileSync(process.execPath, ['scripts/db-push.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: 'ignore',
  });

  return { url: url.toString(), schema };
}

export async function removeTestDatabase(db: TestDatabase): Promise<void> {
  const url = new URL(db.url);
  url.searchParams.delete('schema');
  const admin = new PrismaClient({ datasourceUrl: url.toString() });
  try {
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${db.schema}" CASCADE`);
  } finally {
    await admin.$disconnect();
  }
}
