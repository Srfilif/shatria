import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { levelFromXp } from '../domain/economy';
import { PrismaService } from '../prisma/prisma.service';
import { PROVISIONAL_RD } from '../domain/glicko2';
import { parseHandle } from './handles';

@Injectable()
export class PublicService {
  /**
   * Read-only game by share token. The token is an unguessable capability:
   * the owner can revoke it at any time. The owner's handle is shown only
   * when their profile is public.
   */
  async sharedGame(token: string) {
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) throw new ApiError(404, 'game_not_found', 'Game not found.');
    const game = await this.prisma.game.findUnique({
      where: { shareToken: token },
      include: { user: { select: { displayName: true, avatar: true, handle: true, profileVisibility: true } } },
    });
    if (!game || !game.pgn) throw new ApiError(404, 'game_not_found', 'Game not found.');
    return {
      game: {
        outcome: game.outcome,
        opponent: game.opponent,
        playerColor: game.playerColor,
        moves: game.moves,
        accuracy: game.accuracy,
        pgn: game.pgn,
        at: game.createdAt,
        player: {
          displayName: game.user.displayName,
          avatar: game.user.avatar,
          handle: game.user.profileVisibility === 'public' ? game.user.handle : null,
        },
      },
    };
  }

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Public profile by handle. A private or missing profile answers the same
   * 404, so the endpoint cannot be used to discover who has an account.
   */
  async profile(handleInput: string) {
    let handle: string;
    try {
      handle = parseHandle(handleInput);
    } catch {
      throw notFound();
    }
    const user = await this.prisma.user.findUnique({
      where: { handle },
      include: { account: true },
    });
    if (!user || !user.account || user.profileVisibility !== 'public') throw notFound();

    const recent = await this.prisma.game.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    const a = user.account;
    const online = await this.prisma.rating.findMany({ where: { userId: user.id, games: { gt: 0 } } });
    return {
      profile: {
        handle: user.handle,
        displayName: user.displayName,
        avatar: user.avatar,
        bio: user.bio,
        joinedAt: user.createdAt,
        stats: {
          level: levelFromXp(a.xp),
          xp: a.xp,
          rating: a.rating,
          tacticsRating: a.tacticsRating,
          reputation: a.reputation,
          gamesPlayed: a.gamesPlayed,
          wins: a.wins,
          losses: a.losses,
          draws: a.draws,
          lessonsCompleted: a.lessonsCompleted,
          tacticsSolved: a.tacticsSolved,
          streakBest: a.streakBest,
        },
        onlineRatings: Object.fromEntries(
          online.map(r => [r.pool, { rating: Math.round(r.rating), games: r.games, provisional: r.rd > PROVISIONAL_RD }]),
        ),
        recentGames: recent.map(game => ({
          outcome: game.outcome,
          mode: game.mode,
          opponent: game.opponent,
          moves: game.moves,
          accuracy: game.accuracy,
          at: game.createdAt,
        })),
      },
    };
  }
}

function notFound(): ApiError {
  return new ApiError(404, 'profile_not_found', 'Profile not found.');
}
