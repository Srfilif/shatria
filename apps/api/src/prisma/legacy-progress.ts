import type { PrismaClient } from '@prisma/client';

interface LegacyRow {
  user_id: string;
  lesson_id: string;
  completed_at: string | Date;
}

function toDate(value: string | Date): Date {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

/**
 * Databases created before per-lesson progress stored completions in
 * `lesson_completions`. Fold those rows into `lesson_progress`, recount the
 * account counters and drop the legacy table. Safe to call on every boot:
 * it returns 0 when the table is absent.
 */
export async function migrateLegacyProgress(prisma: PrismaClient): Promise<number> {
  const tables = await prisma.$queryRaw<Array<{ found: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = current_schema() AND table_name = 'lesson_completions'
    ) AS "found"
  `;
  if (!tables[0]?.found) return 0;

  const rows = await prisma.$queryRawUnsafe<LegacyRow[]>(
    'SELECT user_id, lesson_id, completed_at FROM lesson_completions',
  );

  for (const row of rows) {
    const completedAt = toDate(row.completed_at);
    await prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId: row.user_id, lessonId: row.lesson_id } },
      create: {
        userId: row.user_id,
        lessonId: row.lesson_id,
        title: row.lesson_id,
        levelId: null,
        attempts: 1,
        bestScore: 1,
        completedAt,
        updatedAt: completedAt,
      },
      update: {},
    });
  }

  await prisma.$executeRawUnsafe('DROP TABLE lesson_completions');
  await prisma.$executeRawUnsafe(
    `UPDATE accounts SET lessons_completed =
       (SELECT COUNT(*) FROM lesson_progress lp WHERE lp.user_id = accounts.user_id)`,
  );
  return rows.length;
}
