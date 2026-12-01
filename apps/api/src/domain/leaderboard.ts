import type { Prisma } from '@prisma/client';

/** Sort order per leaderboard category (public and friends rankings share it). */
export const LEADERBOARD_ORDER = {
  rating: [{ rating: 'desc' }, { tacticsRating: 'desc' }, { xp: 'desc' }],
  tactics: [{ tacticsRating: 'desc' }, { tacticsSolved: 'desc' }, { xp: 'desc' }],
  xp: [{ xp: 'desc' }, { rating: 'desc' }],
  streak: [{ streakBest: 'desc' }, { xp: 'desc' }],
  wins: [{ wins: 'desc' }, { rating: 'desc' }],
} as const satisfies Record<string, Prisma.AccountOrderByWithRelationInput[]>;

export type LeaderboardCategory = keyof typeof LEADERBOARD_ORDER;

export function parseCategory(input?: string): LeaderboardCategory {
  return (input && input in LEADERBOARD_ORDER ? input : 'rating') as LeaderboardCategory;
}
