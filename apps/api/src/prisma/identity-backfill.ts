import type { PrismaClient } from '@prisma/client';

/**
 * Identity backfill (phase 1).
 *
 * The normalized tables are additive: `users` keeps every legacy column and
 * stays the read source. This function fills the new rows from the existing
 * ones, so a database created before the migration behaves the same.
 *
 * It is safe to call on every boot:
 * - the child rows use `ON CONFLICT DO NOTHING`, so a second run adds nothing;
 * - the one-time legacy decisions (verify the emails of accounts that existed
 *   before phase 2, mirror `disabled_at` into `status`) run only while the
 *   `identity_legacy_v1` marker is absent. The migration inserts that marker
 *   itself, so a later phase cannot re-verify new accounts by accident.
 */
export const LEGACY_IDENTITY_MARKER = 'identity_legacy_v1';

export interface IdentityBackfillResult {
  profiles: number;
  preferences: number;
  privacy: number;
  emails: number;
  legacyApplied: boolean;
}

export async function backfillIdentityRecords(
  prisma: PrismaClient,
  now = new Date(),
): Promise<IdentityBackfillResult> {
  const profiles = await prisma.$executeRawUnsafe(`
    INSERT INTO user_profiles (user_id, display_name, handle, bio, avatar, created_at, updated_at)
    SELECT id, display_name, handle, bio, avatar, created_at, created_at
    FROM users
    ON CONFLICT (user_id) DO NOTHING
  `);

  const preferences = await prisma.$executeRawUnsafe(`
    INSERT INTO user_preferences (user_id, updated_at)
    SELECT id, created_at FROM users
    ON CONFLICT (user_id) DO NOTHING
  `);

  const privacy = await prisma.$executeRawUnsafe(`
    INSERT INTO user_privacy_settings (user_id, profile_visibility, leaderboard_opt_in, updated_at)
    SELECT id, profile_visibility, leaderboard_opt_in, created_at FROM users
    ON CONFLICT (user_id) DO NOTHING
  `);

  const emails = await prisma.$executeRawUnsafe(`
    INSERT INTO user_emails (id, user_id, email, verified_at, is_primary, created_at, updated_at)
    SELECT
      'email_' || md5(id || ':' || email),
      id,
      lower(email),
      created_at,
      true,
      created_at,
      created_at
    FROM users
    ON CONFLICT (email) DO NOTHING
  `);

  const locked = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
    `INSERT INTO data_migrations (id, applied_at) VALUES ($1, $2)
     ON CONFLICT (id) DO NOTHING
     RETURNING id`,
    LEGACY_IDENTITY_MARKER,
    now,
  );
  const legacyApplied = locked.length > 0;

  if (legacyApplied) {
    // Decision approved for phase 1: accounts that existed before email
    // verification shipped are treated as verified. New accounts stay null.
    await prisma.$executeRawUnsafe(
      'UPDATE users SET email_verified_at = created_at WHERE email_verified_at IS NULL',
    );
    // `disabled_at` was the only account state; mirror it into `status`.
    await prisma.$executeRawUnsafe(
      "UPDATE users SET status = 'suspended' WHERE status = 'active' AND disabled_at IS NOT NULL",
    );
  }

  return { profiles, preferences, privacy, emails, legacyApplied };
}
