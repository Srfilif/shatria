import type { Account, User } from '@prisma/client';

export const REWARDS = {
  lessonFirst: { xp: 40, coins: 20 },
  lessonReplay: { xp: 8, coins: 4 },
  exerciseFirst: { xp: 2, coins: 0 },
  tacticFirst: { xp: 20, coins: 12 },
  tacticReplay: { xp: 4, coins: 3 },
  gameWin: { xp: 20, coins: 15 },
  gameDraw: { xp: 12, coins: 8 },
  gameLoss: { xp: 8, coins: 4 },
};

export const OPPONENT_RATINGS: Record<string, number> = {
  'level-1': 400,
  'level-2': 700,
  'level-3': 1000,
  'level-4': 1300,
  'level-5': 1600,
  'level-6': 1900,
  random: 400,
  heuristic: 900,
  rl: 1000,
  nn: 950,
  minimax: 1300,
};

export function eloDelta(rating: number, opponentRating: number, score: number, k = 24): number {
  const expected = 1 / (1 + Math.pow(10, (opponentRating - rating) / 400));
  return Math.round(k * (score - expected));
}

export function levelFromXp(xp: number): number {
  let level = 1;
  let remaining = Math.max(0, Number(xp) || 0);
  let need = 100;
  while (remaining >= need && level < 99) {
    remaining -= need;
    level += 1;
    need = 100 + (level - 1) * 50;
  }
  return level;
}

/**
 * Reputation is a 0–100 activity + fair-play score, recomputed from the
 * account's counters after every progression event.
 */
export interface ReputationInput {
  gamesPlayed: number;
  wins: number;
  lessonsCompleted: number;
  tacticsSolved: number;
}

export function computeReputation(account: ReputationInput): number {
  const games = Number(account.gamesPlayed) || 0;
  const winRate = games ? (Number(account.wins) || 0) / games : 0;
  const activity =
    Math.min(20, games * 0.4) +
    Math.min(18, (Number(account.lessonsCompleted) || 0) * 0.35) +
    Math.min(12, (Number(account.tacticsSolved) || 0) * 0.15);
  const fairPlay = 5;
  return Math.max(0, Math.min(100, Math.round(25 + activity + winRate * 10 + fairPlay)));
}

export function serializeAccount(account: Account) {
  return {
    userId: account.userId,
    xp: account.xp,
    level: levelFromXp(account.xp),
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
    streak: {
      current: account.streakCurrent,
      best: account.streakBest,
      lastActiveDay: account.lastActiveDay,
    },
    updatedAt: account.updatedAt,
  };
}

export function serializeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatar: user.avatar,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    handle: user.handle,
    profileVisibility: user.profileVisibility,
    leaderboardOptIn: user.leaderboardOptIn,
    bio: user.bio,
  };
}

/** Streak bookkeeping on the server's UTC day. Mutates the account object. */
export function touchActivity(account: Account, now: Date): void {
  const today = now.toISOString().slice(0, 10);
  if (account.lastActiveDay === today) return;
  const yesterday = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
  account.streakCurrent = account.lastActiveDay === yesterday ? account.streakCurrent + 1 : 1;
  account.lastActiveDay = today;
  account.streakBest = Math.max(account.streakBest, account.streakCurrent);
}

export function refreshReputation(account: Account): void {
  account.reputation = computeReputation(account);
}
