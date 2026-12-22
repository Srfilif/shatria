import type { Prisma } from '@prisma/client';

/**
 * How Prisma reaches PostgreSQL.
 *
 * - Local, Docker and other hosts: `DATABASE_URL` is set, so Prisma connects
 *   with it directly (unchanged behaviour).
 * - Amplify Gen 3: the deployment sets `AMPLIFY_BACKEND_BRANCH_ARN` and the
 *   `AMPLIFY_DATABASE_*` variables. There is no direct connection: the
 *   Postgres relay takes a short-lived AWS Sign-In token as the password.
 *   `@aws-amplifygen3/db-js` mints it, and Prisma uses it through the `pg`
 *   driver adapter (`@prisma/adapter-pg`).
 */
let resolved: Prisma.PrismaClientOptions | null = null;

function runningOnAmplify(): boolean {
  return Boolean(
    process.env.AMPLIFY_BACKEND_BRANCH_ARN ||
      process.env.AMPLIFY_DATABASE_HOST ||
      process.env.AMPLIFY_BACKEND_URL,
  );
}

/** Resolve the connection once, before Nest builds PrismaService. */
export async function resolvePrismaOptions(): Promise<Prisma.PrismaClientOptions> {
  if (resolved) return resolved;

  const url = process.env.DATABASE_URL;
  if (url) {
    resolved = { datasourceUrl: url };
    return resolved;
  }

  if (!runningOnAmplify()) {
    throw new Error(
      'DATABASE_URL is not set. Copy apps/api/.env.example to apps/api/.env and point it at PostgreSQL.',
    );
  }

  const [{ createDatabaseConnector }, { PrismaPg }] = await Promise.all([
    import('@aws-amplifygen3/db-js'),
    import('@prisma/adapter-pg'),
  ]);
  const config = await createDatabaseConnector().pgConfig();
  resolved = { adapter: new PrismaPg(config) as unknown as Prisma.PrismaClientOptions['adapter'] };
  return resolved;
}

/** The connection resolved at startup. Throws if `resolvePrismaOptions` was not called. */
export function prismaOptions(): Prisma.PrismaClientOptions {
  if (!resolved) {
    throw new Error('Prisma connection was not resolved. Call resolvePrismaOptions() before creating the app.');
  }
  return resolved;
}
