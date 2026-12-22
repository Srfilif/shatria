/**
 * identity.test.ts — Phase 1: the normalized identity rows are created for
 * new accounts, filled for legacy accounts, and the one-time legacy decisions
 * never touch an account created after the marker exists.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import { AuthService } from '../src/auth/auth.service';
import { MfaService } from '../src/auth/mfa.service';
import type { MailService } from '../src/mail/mail.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { backfillIdentityRecords, LEGACY_IDENTITY_MARKER } from '../src/prisma/identity-backfill';
import { createTestDatabase, removeTestDatabase } from './helpers';

process.env.MAIL_EXPOSE_DEV_TOKENS = 'true';
const silentMail = { send: async () => undefined } as unknown as MailService;

test('identity: normalized rows, backfill and legacy markers', async t => {
  const db = await createTestDatabase('test_identity');
  const prisma = new PrismaClient({ datasourceUrl: db.url });
  const auth = new AuthService(
    prisma as unknown as PrismaService,
    silentMail,
    new MfaService(prisma as unknown as PrismaService),
  );

  try {
    await t.test('a legacy account gets profile, preferences, privacy and a verified email', async () => {
      const createdAt = new Date('2026-01-01T09:00:00.000Z');
      await prisma.user.create({
        data: {
          id: 'legacy-1',
          email: 'old@example.com',
          passwordHash: 'hash',
          passwordSalt: 'salt',
          displayName: 'Old Player',
          handle: 'old_player',
          profileVisibility: 'public',
          leaderboardOptIn: true,
          bio: 'hi',
          createdAt,
        },
      });
      await prisma.account.create({
        data: { userId: 'legacy-1', updatedAt: createdAt },
      });
      // Suspended before the migration: the one-time mirror must set status.
      await prisma.user.create({
        data: {
          id: 'legacy-2',
          email: 'gone@example.com',
          passwordHash: 'hash',
          passwordSalt: 'salt',
          displayName: 'Gone',
          createdAt: new Date('2026-02-01T09:00:00.000Z'),
          disabledAt: new Date('2026-03-01T09:00:00.000Z'),
        },
      });

      const result = await backfillIdentityRecords(prisma);
      assert.equal(result.profiles, 2);
      assert.equal(result.preferences, 2);
      assert.equal(result.privacy, 2);
      assert.equal(result.emails, 2);
      assert.equal(result.legacyApplied, true);

      const profile = await prisma.userProfile.findUnique({ where: { userId: 'legacy-1' } });
      assert.equal(profile?.displayName, 'Old Player');
      assert.equal(profile?.handle, 'old_player');

      const privacy = await prisma.userPrivacySettings.findUnique({ where: { userId: 'legacy-1' } });
      assert.equal(privacy?.profileVisibility, 'public');
      assert.equal(privacy?.leaderboardOptIn, true);
      assert.equal(privacy?.statsVisibility, 'private');

      const email = await prisma.userEmail.findUnique({ where: { email: 'old@example.com' } });
      assert.equal(email?.userId, 'legacy-1');
      assert.equal(email?.isPrimary, true);
      assert.equal(email?.verifiedAt?.toISOString(), createdAt.toISOString());

      const user = await prisma.user.findUnique({ where: { id: 'legacy-1' } });
      assert.equal(user?.status, 'active');
      assert.equal(user?.emailVerifiedAt?.toISOString(), createdAt.toISOString());

      const suspended = await prisma.user.findUnique({ where: { id: 'legacy-2' } });
      assert.equal(suspended?.status, 'suspended');

      const marker = await prisma.dataMigration.findUnique({ where: { id: LEGACY_IDENTITY_MARKER } });
      assert.ok(marker);
    });

    await t.test('a second run adds no rows and keeps the marker', async () => {
      const again = await backfillIdentityRecords(prisma);
      assert.equal(again.profiles, 0);
      assert.equal(again.preferences, 0);
      assert.equal(again.privacy, 0);
      assert.equal(again.emails, 0);
      assert.equal(again.legacyApplied, false);

      assert.equal(await prisma.userProfile.count(), 2);
      assert.equal(await prisma.userEmail.count(), 2);
    });

    await t.test('an account created after the marker keeps an unverified email', async () => {
      const registered = await auth.register({
        email: 'new@example.com',
        password: 'correct horse battery staple',
        displayName: 'New Player',
      });
      assert.equal(registered.verificationRequired, true);
      assert.ok(registered.devToken);
      const user = await prisma.user.findUnique({ where: { email: 'new@example.com' } });
      assert.ok(user);
      const userId = user.id;

      assert.equal(user.status, 'pending_verification');
      assert.equal(user.emailVerifiedAt, null);
      assert.equal(user.lastLoginAt, null);

      assert.ok(await prisma.userProfile.findUnique({ where: { userId } }));
      assert.ok(await prisma.userPreferences.findUnique({ where: { userId } }));
      const privacy = await prisma.userPrivacySettings.findUnique({ where: { userId } });
      assert.equal(privacy?.profileVisibility, 'private');
      assert.equal(privacy?.allowMessages, false);

      const email = await prisma.userEmail.findUnique({ where: { email: 'new@example.com' } });
      assert.equal(email?.userId, userId);
      assert.equal(email?.verifiedAt, null);

      // The boot backfill must not verify this account: the marker is present.
      const after = await backfillIdentityRecords(prisma);
      assert.equal(after.legacyApplied, false);
      const stillUnverified = await prisma.user.findUnique({ where: { id: userId } });
      assert.equal(stillUnverified?.emailVerifiedAt, null);

      // The verification link activates it.
      const verified = await auth.verifyEmail(registered.devToken as string);
      assert.equal(verified.ok, true);
      const active = await prisma.user.findUnique({ where: { id: userId } });
      assert.equal(active?.status, 'active');
      assert.ok(active?.emailVerifiedAt instanceof Date);
    });

    await t.test('a successful login records the last access', async () => {
      const before = await prisma.user.findUnique({ where: { email: 'new@example.com' } });
      assert.equal(before?.lastLoginAt, null);

      await auth.login(
        { email: 'new@example.com', password: 'correct horse battery staple' },
        { userAgent: null, ipHash: null },
      );

      const after = await prisma.user.findUnique({ where: { email: 'new@example.com' } });
      assert.ok(after?.lastLoginAt instanceof Date);
    });

    await t.test('deleting the account removes its identity rows by cascade', async () => {
      const user = await prisma.user.findUnique({ where: { email: 'new@example.com' } });
      assert.ok(user);
      await prisma.user.delete({ where: { id: user.id } });

      assert.equal(await prisma.userProfile.count({ where: { userId: user.id } }), 0);
      assert.equal(await prisma.userPreferences.count({ where: { userId: user.id } }), 0);
      assert.equal(await prisma.userPrivacySettings.count({ where: { userId: user.id } }), 0);
      assert.equal(await prisma.userEmail.count({ where: { userId: user.id } }), 0);
    });
  } finally {
    await prisma.$disconnect();
    await removeTestDatabase(db);
  }
});
