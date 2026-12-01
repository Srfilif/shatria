import { Injectable } from '@nestjs/common';
import type { Account, Prisma } from '@prisma/client';
import crypto from 'node:crypto';
import { ApiError, unauthorized } from '../common/api-error';
import { accountPayload } from '../common/payload';
import {
  clamp,
  optionalString,
  requireEnum,
  requireNumber,
  requireString,
} from '../common/validation';
import {
  OPPONENT_RATINGS,
  REWARDS,
  eloDelta,
  refreshReputation,
  touchActivity,
} from '../domain/economy';
import { PrismaService } from '../prisma/prisma.service';
import {
  ExerciseDto,
  GameDto,
  ImportProgressDto,
  LessonDto,
  TacticDto,
} from './dto';

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,79}$/;
const EXERCISE_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,119}$/;
const MAX_IMPORT_LESSONS = 1000;
const MAX_IMPORT_EXERCISES = 5000;

/**
 * Daily caps on first-completion rewards. Lesson and puzzle ids are authored in
 * the client, so the server cannot yet validate them against the curriculum;
 * these caps bound what a fabricated stream of ids could earn in a day.
 */
const DAILY_CAPS = { lessons: 30, exerciseXp: 100, tactics: 60, games: 40 };

type Tx = Prisma.TransactionClient;

interface ImportedLesson {
  lessonId: string;
  title: string | null;
  levelId: number | null;
  attempts: number;
  bestScore: number;
  completedAt: Date;
}

interface ImportedExercise {
  key: string;
  attempts: number;
  correct: number;
  firstCorrect: boolean;
  lastAt: Date;
  lessonId: string | null;
  stepIndex: number | null;
}

function dayStart(date: Date): Date {
  return new Date(`${date.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

function isoOr(value: unknown, fallback: Date): Date {
  if (typeof value !== 'string' || value.length > 40) return fallback;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time) : fallback;
}

function splitExerciseKey(key: string): { lessonId: string | null; stepIndex: number | null } {
  const index = key.lastIndexOf(':');
  if (index <= 0) return { lessonId: null, stepIndex: null };
  const stepIndex = Number(key.slice(index + 1));
  return {
    lessonId: key.slice(0, index),
    stepIndex: Number.isInteger(stepIndex) ? stepIndex : null,
  };
}

function asRecord(entry: unknown, label: string): Record<string, unknown> {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new ApiError(400, 'invalid_request', `Each imported ${label} must be an object.`);
  }
  return entry as Record<string, unknown>;
}

function cleanImportedLesson(entry: unknown, fallbackAt: Date): ImportedLesson {
  const source = asRecord(entry, 'lesson');
  return {
    lessonId: requireString(source.lessonId, 'lessons[].lessonId', {
      min: 2,
      max: 80,
      pattern: ID_PATTERN,
    }),
    title: optionalString(source.title, 120),
    levelId:
      source.levelId == null
        ? null
        : Math.round(requireNumber(source.levelId, 'lessons[].levelId', { min: 0, max: 99 })),
    attempts: Math.round(
      requireNumber(source.attempts ?? 1, 'lessons[].attempts', { min: 0, max: 100_000 }),
    ),
    bestScore: clamp(
      requireNumber(source.bestScore ?? 1, 'lessons[].bestScore', { min: 0, max: 1 }),
      0,
      1,
    ),
    completedAt: isoOr(source.completedAt, fallbackAt),
  };
}

function cleanImportedExercise(entry: unknown, fallbackAt: Date): ImportedExercise {
  const source = asRecord(entry, 'exercise');
  const key = requireString(source.key ?? source.exerciseKey, 'exercises[].key', {
    min: 3,
    max: 120,
    pattern: EXERCISE_KEY_PATTERN,
  });
  const attempts = Math.round(
    requireNumber(source.attempts ?? 0, 'exercises[].attempts', { min: 0, max: 100_000 }),
  );
  const correct = Math.round(
    requireNumber(source.correct ?? 0, 'exercises[].correct', { min: 0, max: 100_000 }),
  );
  return {
    key,
    attempts,
    correct: Math.min(correct, attempts),
    firstCorrect: source.firstCorrect === true,
    lastAt: isoOr(source.lastAt, fallbackAt),
    ...splitExerciseKey(key),
  };
}

@Injectable()
export class ProgressService {
  constructor(private readonly prisma: PrismaService) {}

  async snapshot(userId: string) {
    const [lessons, exercises] = await Promise.all([
      this.prisma.lessonProgress.findMany({
        where: { userId },
        orderBy: { completedAt: 'desc' },
      }),
      this.prisma.exerciseProgress.findMany({
        where: { userId },
        orderBy: { lastAt: 'desc' },
      }),
    ]);

    return {
      lessons: lessons.map(row => ({
        lessonId: row.lessonId,
        title: row.title,
        levelId: row.levelId,
        attempts: row.attempts,
        bestScore: row.bestScore,
        completedAt: row.completedAt,
        updatedAt: row.updatedAt,
      })),
      exercises: exercises.map(row => ({
        key: row.exerciseKey,
        lessonId: row.lessonId,
        stepIndex: row.stepIndex,
        attempts: row.attempts,
        correct: row.correctCount,
        firstCorrect: row.firstCorrect,
        lastAt: row.lastAt,
      })),
      totals: { lessons: lessons.length, exercises: exercises.length },
    };
  }

  async completeLesson(userId: string, dto: LessonDto) {
    const lessonId = requireString(dto.lessonId, 'lessonId', {
      min: 2,
      max: 80,
      pattern: ID_PATTERN,
    });
    const title = optionalString(dto.title, 120) || lessonId;
    const levelId =
      dto.levelId == null
        ? null
        : Math.round(requireNumber(dto.levelId, 'levelId', { min: 0, max: 99 }));
    const score = clamp(requireNumber(dto.score ?? 1, 'score', { min: 0, max: 1 }), 0, 1);
    const at = new Date();

    const event = await this.prisma.$transaction(async tx => {
      const account = await this.loadAccount(tx, userId);
      const existing = await tx.lessonProgress.findUnique({
        where: { userId_lessonId: { userId, lessonId } },
      });
      const completedToday = await tx.lessonProgress.count({
        where: { userId, completedAt: { gte: dayStart(at) } },
      });
      const first = !existing && completedToday < DAILY_CAPS.lessons;

      const saved = await this.upsertLesson(tx, userId, {
        lessonId,
        title,
        levelId,
        score,
        at,
      });
      account.lessonsCompleted = await tx.lessonProgress.count({ where: { userId } });

      const base = first ? REWARDS.lessonFirst : REWARDS.lessonReplay;
      const xp = first ? Math.round(base.xp * (0.6 + score * 0.4)) : base.xp;
      const coins = base.coins;

      touchActivity(account, at);
      await this.grant(tx, account, {
        xp,
        coins,
        kind: 'lesson',
        ref: lessonId,
        at,
      });
      refreshReputation(account);
      account.updatedAt = at;
      await this.saveAccount(tx, account);

      return {
        kind: 'lesson',
        lessonId,
        title,
        firstTime: first,
        score,
        xp,
        coins,
        attempts: saved.attempts,
        bestScore: saved.bestScore,
      };
    });

    return { ...(await accountPayload(this.prisma, userId)), event };
  }

  async recordExercise(userId: string, dto: ExerciseDto) {
    const exerciseKey = requireString(dto.exerciseKey, 'exerciseKey', {
      min: 3,
      max: 120,
      pattern: EXERCISE_KEY_PATTERN,
    });
    const correct = dto.correct === true;
    const at = new Date();

    const event = await this.prisma.$transaction(async tx => {
      const account = await this.loadAccount(tx, userId);
      const existing = await tx.exerciseProgress.findUnique({
        where: { userId_exerciseKey: { userId, exerciseKey } },
      });
      const { lessonId, stepIndex } = splitExerciseKey(exerciseKey);
      let firstCorrect = false;
      let xp = 0;

      if (!existing) {
        await tx.exerciseProgress.create({
          data: {
            userId,
            exerciseKey,
            lessonId,
            stepIndex,
            attempts: 1,
            correctCount: correct ? 1 : 0,
            firstCorrect: correct,
            lastAt: at,
          },
        });
        firstCorrect = correct;
      } else {
        firstCorrect = !existing.firstCorrect && correct;
        await tx.exerciseProgress.update({
          where: { userId_exerciseKey: { userId, exerciseKey } },
          data: {
            attempts: { increment: 1 },
            correctCount: correct ? { increment: 1 } : undefined,
            firstCorrect: existing.firstCorrect || correct,
            lastAt: at,
            lessonId: existing.lessonId ?? lessonId,
            stepIndex: existing.stepIndex ?? stepIndex,
          },
        });
      }

      if (firstCorrect) {
        const xpToday = await tx.ledgerEntry.count({
          where: { userId, kind: 'exercise', createdAt: { gte: dayStart(at) } },
        });
        if (xpToday < DAILY_CAPS.exerciseXp) {
          xp = REWARDS.exerciseFirst.xp;
          await this.grant(tx, account, {
            xp,
            coins: 0,
            kind: 'exercise',
            ref: exerciseKey,
            at,
          });
        }
      }

      touchActivity(account, at);
      refreshReputation(account);
      account.updatedAt = at;
      await this.saveAccount(tx, account);

      return { kind: 'exercise', exerciseKey, correct, firstCorrect, xp };
    });

    return { ...(await accountPayload(this.prisma, userId)), event };
  }

  async recordTactic(userId: string, dto: TacticDto) {
    const puzzleId = requireString(dto.puzzleId, 'puzzleId', {
      min: 2,
      max: 80,
      pattern: ID_PATTERN,
    });
    const puzzleRating = Math.round(
      requireNumber(dto.rating ?? 800, 'rating', { min: 400, max: 2800 }),
    );
    const solved = dto.solved === true;
    requireNumber(dto.timeMs ?? 0, 'timeMs', { min: 0, max: 3_600_000 });
    requireNumber(dto.hintsUsed ?? 0, 'hintsUsed', { min: 0, max: 20, integer: true });
    const at = new Date();

    const event = await this.prisma.$transaction(async tx => {
      const account = await this.loadAccount(tx, userId);
      const alreadySolved = Boolean(
        await tx.tacticSolve.findUnique({
          where: { userId_puzzleId: { userId, puzzleId } },
        }),
      );
      const solvedToday = await tx.tacticSolve.count({
        where: { userId, solvedAt: { gte: dayStart(at) } },
      });
      const firstSolve = !alreadySolved && solvedToday < DAILY_CAPS.tactics;

      const delta = eloDelta(account.tacticsRating, puzzleRating, solved ? 1 : 0, 32);
      account.tacticsRating = clamp(account.tacticsRating + delta, 100, 3000);

      let xp = 0;
      let coins = 0;
      if (solved) {
        account.tacticsSolved += 1;
        if (firstSolve) {
          await tx.tacticSolve.create({
            data: { userId, puzzleId, solvedAt: at },
          });
          xp = REWARDS.tacticFirst.xp + Math.min(15, Math.round(puzzleRating / 200));
          coins = REWARDS.tacticFirst.coins;
        } else {
          xp = REWARDS.tacticReplay.xp;
          coins = REWARDS.tacticReplay.coins;
        }
      }

      touchActivity(account, at);
      if (xp || coins) {
        await this.grant(tx, account, { xp, coins, kind: 'tactic', ref: puzzleId, at });
      }
      refreshReputation(account);
      account.updatedAt = at;
      await this.saveAccount(tx, account);

      return {
        kind: 'tactic',
        puzzleId,
        solved,
        firstSolve,
        delta,
        rating: account.tacticsRating,
        xp,
        coins,
      };
    });

    return { ...(await accountPayload(this.prisma, userId)), event };
  }

  async recordGame(userId: string, dto: GameDto) {
    const outcome = requireEnum(dto.outcome, 'outcome', ['win', 'loss', 'draw'] as const);
    const mode = requireEnum(dto.mode ?? 'pvb', 'mode', ['pvb'] as const);
    const moves = Math.round(requireNumber(dto.moves ?? 0, 'moves', { min: 0, max: 600 }));
    const playerColor = requireEnum(dto.playerColor ?? 'w', 'playerColor', ['w', 'b'] as const);
    const opponent = optionalString(dto.opponent, 60) || 'Bot';
    const botId = optionalString(dto.botId, 40);
    const accuracy =
      dto.accuracy == null
        ? null
        : clamp(requireNumber(dto.accuracy, 'accuracy', { min: 0, max: 100 }), 0, 100);
    const pgn = optionalString(dto.pgn, 200_000);
    const at = new Date();

    // A client-supplied id makes retries idempotent (the same game is stored once).
    const gameId = optionalString(dto.gameId, 80) || crypto.randomUUID();

    const event = await this.prisma.$transaction(async tx => {
      const duplicate = await tx.game.findUnique({ where: { id: gameId } });
      if (duplicate && duplicate.userId === userId) {
        return { kind: 'game', duplicate: true, gameId, outcome, xp: 0, coins: 0 };
      }
      if (duplicate) {
        throw new ApiError(409, 'game_exists', 'That game id is already in use.');
      }

      const account = await this.loadAccount(tx, userId);
      const score = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
      const opponentRating = OPPONENT_RATINGS[botId ?? ''] ?? 800;
      const delta = eloDelta(account.rating, opponentRating, score, 24);
      account.rating = clamp(account.rating + delta, 100, 3000);
      account.ratingGames += 1;

      const reward =
        outcome === 'win'
          ? REWARDS.gameWin
          : outcome === 'draw'
            ? REWARDS.gameDraw
            : REWARDS.gameLoss;
      const gamesToday = await tx.game.count({
        where: { userId, createdAt: { gte: dayStart(at) } },
      });
      const paid = gamesToday < DAILY_CAPS.games;
      const xp = paid ? reward.xp : 0;
      const coins = paid ? reward.coins : 0;

      account.gamesPlayed += 1;
      if (outcome === 'win') account.wins += 1;
      else if (outcome === 'loss') account.losses += 1;
      else account.draws += 1;

      touchActivity(account, at);
      if (xp || coins) {
        await this.grant(tx, account, { xp, coins, kind: 'game', ref: gameId, at });
      }
      refreshReputation(account);
      account.updatedAt = at;
      await this.saveAccount(tx, account);

      await tx.game.create({
        data: {
          id: gameId,
          userId,
          mode,
          outcome,
          opponent,
          botId,
          playerColor,
          moves,
          accuracy,
          pgn,
          ratingDelta: delta,
          createdAt: at,
        },
      });

      return {
        kind: 'game',
        gameId,
        duplicate: false,
        outcome,
        opponentRating,
        delta,
        rating: account.rating,
        xp,
        coins,
        capped: !paid,
      };
    });

    return { ...(await accountPayload(this.prisma, userId)), event };
  }

  /**
   * Merge offline learning records. Historical progress never re-pays XP or
   * coins; it only restores the stored attempts, scores and completion dates.
   */
  async importProgress(userId: string, dto: ImportProgressDto) {
    const lessonInput = dto.lessons ?? [];
    const exerciseInput = dto.exercises ?? [];
    if (!Array.isArray(lessonInput) || !Array.isArray(exerciseInput)) {
      throw new ApiError(400, 'invalid_request', 'lessons and exercises must be arrays.');
    }
    if (lessonInput.length > MAX_IMPORT_LESSONS) {
      throw new ApiError(
        400,
        'too_many_entries',
        `At most ${MAX_IMPORT_LESSONS} lessons can be imported at once.`,
      );
    }
    if (exerciseInput.length > MAX_IMPORT_EXERCISES) {
      throw new ApiError(
        400,
        'too_many_entries',
        `At most ${MAX_IMPORT_EXERCISES} exercises can be imported at once.`,
      );
    }

    const at = new Date();
    const fallbackAt = at;
    const lessons = lessonInput.map(entry => cleanImportedLesson(entry, fallbackAt));
    const exercises = exerciseInput.map(entry => cleanImportedExercise(entry, fallbackAt));

    await this.prisma.$transaction(
      async tx => {
        const account = await this.loadAccount(tx, userId);

        for (const lesson of lessons) {
          const existing = await tx.lessonProgress.findUnique({
            where: { userId_lessonId: { userId, lessonId: lesson.lessonId } },
          });
          if (!existing) {
            await tx.lessonProgress.create({
              data: {
                userId,
                lessonId: lesson.lessonId,
                title: lesson.title || lesson.lessonId,
                levelId: lesson.levelId,
                attempts: Math.max(1, lesson.attempts),
                bestScore: lesson.bestScore,
                completedAt: lesson.completedAt,
                updatedAt: fallbackAt,
              },
            });
          } else {
            await tx.lessonProgress.update({
              where: { userId_lessonId: { userId, lessonId: lesson.lessonId } },
              data: {
                attempts: Math.max(existing.attempts, lesson.attempts),
                bestScore: Math.max(existing.bestScore, lesson.bestScore),
                completedAt:
                  lesson.completedAt < existing.completedAt
                    ? lesson.completedAt
                    : existing.completedAt,
                updatedAt:
                  fallbackAt > existing.updatedAt ? fallbackAt : existing.updatedAt,
                title: existing.title ?? (lesson.title || lesson.lessonId),
                levelId: existing.levelId ?? lesson.levelId,
              },
            });
          }
        }

        for (const exercise of exercises) {
          const existing = await tx.exerciseProgress.findUnique({
            where: { userId_exerciseKey: { userId, exerciseKey: exercise.key } },
          });
          if (!existing) {
            await tx.exerciseProgress.create({
              data: {
                userId,
                exerciseKey: exercise.key,
                lessonId: exercise.lessonId,
                stepIndex: exercise.stepIndex,
                attempts: exercise.attempts,
                correctCount: exercise.correct,
                firstCorrect: exercise.firstCorrect,
                lastAt: exercise.lastAt,
              },
            });
          } else {
            await tx.exerciseProgress.update({
              where: { userId_exerciseKey: { userId, exerciseKey: exercise.key } },
              data: {
                attempts: Math.max(existing.attempts, exercise.attempts),
                correctCount: Math.max(existing.correctCount, exercise.correct),
                firstCorrect: existing.firstCorrect || exercise.firstCorrect,
                lastAt: exercise.lastAt > existing.lastAt ? exercise.lastAt : existing.lastAt,
                lessonId: existing.lessonId ?? exercise.lessonId,
                stepIndex: existing.stepIndex ?? exercise.stepIndex,
              },
            });
          }
        }

        account.lessonsCompleted = await tx.lessonProgress.count({ where: { userId } });
        refreshReputation(account);
        account.updatedAt = fallbackAt;
        await this.saveAccount(tx, account);
      },
      { timeout: 20_000 },
    );

    return {
      ...(await accountPayload(this.prisma, userId)),
      progress: await this.snapshot(userId),
      imported: { lessons: lessons.length, exercises: exercises.length },
    };
  }

  private async upsertLesson(
    tx: Tx,
    userId: string,
    input: {
      lessonId: string;
      title: string;
      levelId: number | null;
      score: number;
      at: Date;
    },
  ) {
    const existing = await tx.lessonProgress.findUnique({
      where: { userId_lessonId: { userId, lessonId: input.lessonId } },
    });

    if (!existing) {
      await tx.lessonProgress.create({
        data: {
          userId,
          lessonId: input.lessonId,
          title: input.title || input.lessonId,
          levelId: input.levelId,
          attempts: 1,
          bestScore: input.score,
          completedAt: input.at,
          updatedAt: input.at,
        },
      });
      return { first: true, attempts: 1, bestScore: input.score };
    }

    const bestScore = Math.max(existing.bestScore, input.score);
    await tx.lessonProgress.update({
      where: { userId_lessonId: { userId, lessonId: input.lessonId } },
      data: {
        attempts: { increment: 1 },
        bestScore,
        title: input.title || undefined,
        levelId: input.levelId ?? undefined,
        updatedAt: input.at,
      },
    });

    return { first: false, attempts: existing.attempts + 1, bestScore };
  }

  private async loadAccount(tx: Tx, userId: string): Promise<Account> {
    const account = await tx.account.findUnique({ where: { userId } });
    if (!account) throw unauthorized();
    return account;
  }

  private async grant(
    tx: Tx,
    account: Account,
    input: { xp: number; coins: number; kind: string; ref?: string | null; at: Date },
  ): Promise<void> {
    account.xp += input.xp;
    account.coins += input.coins;
    await tx.ledgerEntry.create({
      data: {
        userId: account.userId,
        kind: input.kind,
        ref: input.ref ?? null,
        xp: input.xp,
        coins: input.coins,
        createdAt: input.at,
      },
    });
  }

  private async saveAccount(tx: Tx, account: Account): Promise<void> {
    await tx.account.update({
      where: { userId: account.userId },
      data: {
        xp: account.xp,
        coins: account.coins,
        reputation: account.reputation,
        rating: account.rating,
        ratingGames: account.ratingGames,
        tacticsRating: account.tacticsRating,
        lessonsCompleted: account.lessonsCompleted,
        tacticsSolved: account.tacticsSolved,
        gamesPlayed: account.gamesPlayed,
        wins: account.wins,
        losses: account.losses,
        draws: account.draws,
        streakCurrent: account.streakCurrent,
        streakBest: account.streakBest,
        lastActiveDay: account.lastActiveDay,
        updatedAt: account.updatedAt,
      },
    });
  }
}
