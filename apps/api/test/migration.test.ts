/**
 * migration.test.ts — Existing databases must upgrade without losing the
 * lesson completions that powered the old first-completion rewards.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import { migrateLegacyProgress } from '../src/prisma/legacy-progress';
import { createTestDatabase, removeTestDatabase } from './helpers';

test('legacy lesson completions are folded into lesson_progress', async () => {
  const db = await createTestDatabase('test_migration');
  const prisma = new PrismaClient({ datasourceUrl: db.url });

  try {
    await prisma.user.create({
      data: {
        id: 'user-1',
        email: 'old@example.com',
        passwordHash: 'hash',
        passwordSalt: 'salt',
        displayName: 'Old',
        createdAt: new Date('2026-01-01T09:00:00.000Z'),
      },
    });

    await prisma.$executeRawUnsafe(`
      CREATE TABLE lesson_completions (
        user_id text NOT NULL,
        lesson_id text NOT NULL,
        completed_at timestamptz NOT NULL,
        PRIMARY KEY (user_id, lesson_id)
      )
    `);
    await prisma.$executeRawUnsafe(`
      INSERT INTO lesson_completions (user_id, lesson_id, completed_at)
      VALUES ('user-1', 'l0-old', '2026-01-01T10:00:00.000Z')
    `);

    const migrated = await migrateLegacyProgress(prisma);
    assert.equal(migrated, 1);

    const row = await prisma.lessonProgress.findUnique({
      where: { userId_lessonId: { userId: 'user-1', lessonId: 'l0-old' } },
    });
    assert.ok(row);
    assert.equal(row.attempts, 1);
    assert.equal(row.bestScore, 1);
    assert.equal(row.completedAt.toISOString(), '2026-01-01T10:00:00.000Z');

    const legacy = await prisma.$queryRaw<Array<{ found: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = current_schema() AND table_name = 'lesson_completions'
      ) AS "found"
    `;
    assert.equal(legacy[0].found, false, 'the legacy table is dropped');

    const again = await migrateLegacyProgress(prisma);
    assert.equal(again, 0);
    assert.equal(await prisma.lessonProgress.count(), 1);
  } finally {
    await prisma.$disconnect();
    await removeTestDatabase(db);
  }
});
