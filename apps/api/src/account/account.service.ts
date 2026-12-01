import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ApiError, unauthorized } from '../common/api-error';
import { accountPayload } from '../common/payload';
import { clampLimit, optionalString } from '../common/validation';
import { DEFAULT_LOADOUT, itemById } from '../domain/catalogue';
import { LEADERBOARD_ORDER, parseCategory } from '../domain/leaderboard';
import { PrismaService } from '../prisma/prisma.service';
import { parseHandle } from '../social/handles';
import { UpdateGameDto, UpdateProfileDto } from './dto';

@Injectable()
export class AccountService {
  constructor(private readonly prisma: PrismaService) {}

  async games(userId: string, limitInput: unknown) {
    const limit = Math.min(100, Math.max(1, Math.round(Number(limitInput) || 10)));
    const rows = await this.prisma.game.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return {
      games: rows.map(row => ({
        id: row.id,
        mode: row.mode,
        outcome: row.outcome,
        opponent: row.opponent,
        botId: row.botId,
        playerColor: row.playerColor,
        moves: row.moves,
        accuracy: row.accuracy,
        ratingDelta: row.ratingDelta,
        pgn: row.pgn,
        shareToken: row.shareToken,
        createdAt: row.createdAt,
      })),
    };
  }

  /** Games are always addressed by owner, so one player can never touch another's. */
  private async ownedGame(userId: string, id: string) {
    const game = await this.prisma.game.findFirst({ where: { id, userId } });
    if (!game) throw new ApiError(404, 'game_not_found', 'Game not found.');
    return game;
  }

  async updateGame(userId: string, id: string, dto: UpdateGameDto) {
    await this.ownedGame(userId, id);
    if (typeof dto.accuracy === 'number') {
      await this.prisma.game.update({ where: { id }, data: { accuracy: Math.round(dto.accuracy * 10) / 10 } });
    }
    return { ok: true };
  }

  async deleteGame(userId: string, id: string) {
    await this.ownedGame(userId, id);
    await this.prisma.game.delete({ where: { id } });
  }

  /** Create (or return) the read-only share token for a game. */
  async shareGame(userId: string, id: string) {
    const game = await this.ownedGame(userId, id);
    if (!game.pgn) throw new ApiError(400, 'no_pgn', 'This game has no moves to share.');
    if (game.shareToken) return { token: game.shareToken };
    const token = randomBytes(12).toString('base64url');
    await this.prisma.game.update({ where: { id }, data: { shareToken: token } });
    return { token };
  }

  async unshareGame(userId: string, id: string) {
    await this.ownedGame(userId, id);
    await this.prisma.game.update({ where: { id }, data: { shareToken: null } });
  }

  async ledger(userId: string, limitInput: unknown) {
    const limit = clampLimit(limitInput, 20);
    const rows = await this.prisma.ledgerEntry.findMany({
      where: { userId },
      orderBy: { id: 'desc' },
      take: limit,
    });
    return {
      entries: rows.map(row => ({
        kind: row.kind,
        ref: row.ref,
        xp: row.xp,
        coins: row.coins,
        at: row.createdAt,
      })),
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const displayName = optionalString(dto.displayName, 24);
    const avatarId = optionalString(dto.avatarId, 64);

    if (displayName != null && displayName.length < 2) {
      throw new ApiError(400, 'invalid_display_name', 'Display name must be at least 2 characters.');
    }

    const handle = dto.handle == null || dto.handle === '' ? null : parseHandle(dto.handle);
    const bio = optionalString(dto.bio, 160);
    let avatarEmoji: string | null = null;

    await this.prisma.$transaction(async tx => {
      if (avatarId) {
        const item = itemById(avatarId);
        if (!item || item.kind !== 'avatar') {
          throw new ApiError(400, 'invalid_avatar', 'Unknown avatar.');
        }
        const owned = await tx.inventoryItem.findUnique({
          where: { userId_itemId: { userId, itemId: avatarId } },
        });
        if (!owned) {
          throw new ApiError(403, 'not_owned', 'You do not own that avatar.');
        }
        avatarEmoji = item.emoji ?? null;
        await tx.loadout.upsert({
          where: { userId },
          create: {
            userId,
            board: DEFAULT_LOADOUT.board,
            pieces: DEFAULT_LOADOUT.pieces,
            avatar: avatarId,
          },
          update: { avatar: avatarId },
        });
      }

      if (dto.profileVisibility === 'public') {
        const current = await tx.user.findUnique({ where: { id: userId }, select: { handle: true } });
        if (!(handle ?? current?.handle)) {
          throw new ApiError(400, 'handle_required', 'Choose a handle before making your profile public.');
        }
      }
      const data = {
        displayName: displayName ?? undefined,
        avatar: avatarEmoji ?? undefined,
        handle: handle ?? undefined,
        bio: dto.bio === undefined ? undefined : bio,
        profileVisibility: dto.profileVisibility,
        leaderboardOptIn: dto.leaderboardOptIn,
      };
      if (Object.values(data).some(value => value !== undefined)) {
        try {
          await tx.user.update({ where: { id: userId }, data });
        } catch (error) {
          if ((error as { code?: string }).code === 'P2002') {
            throw new ApiError(409, 'handle_taken', 'That handle is already taken.');
          }
          throw error;
        }
      }
    });

    return accountPayload(this.prisma, userId);
  }

  /**
   * Public ranking by category. Only players who opted in appear; the link to
   * their profile is included only when that profile is public too.
   */
  async leaderboard(categoryInput?: string) {
    if (categoryInput === 'bullet' || categoryInput === 'blitz' || categoryInput === 'rapid') {
      return this.onlineLeaderboard(categoryInput);
    }
    const category = parseCategory(categoryInput);
    const rows = await this.prisma.account.findMany({
      where: {
        user: { leaderboardOptIn: true },
        OR: [{ gamesPlayed: { gt: 0 } }, { xp: { gt: 0 } }],
      },
      include: {
        user: { select: { displayName: true, avatar: true, handle: true, profileVisibility: true } },
      },
      orderBy: [...LEADERBOARD_ORDER[category]],
      take: 25,
    });

    return {
      category,
      players: rows.map((row, index) => ({
        rank: index + 1,
        displayName: row.user.displayName,
        avatar: row.user.avatar,
        handle: row.user.profileVisibility === 'public' ? row.user.handle : null,
        rating: row.rating,
        tacticsRating: row.tacticsRating,
        reputation: row.reputation,
        xp: row.xp,
        streakBest: row.streakBest,
        gamesPlayed: row.gamesPlayed,
        wins: row.wins,
      })),
    };
  }

  /** Online rating ranking for one pool. Needs 5 games so a lucky first win does not top the list. */
  private async onlineLeaderboard(pool: 'bullet' | 'blitz' | 'rapid') {
    const rows = await this.prisma.rating.findMany({
      where: { pool, games: { gte: 5 }, user: { leaderboardOptIn: true } },
      include: { user: { select: { displayName: true, avatar: true, handle: true, profileVisibility: true } } },
      orderBy: [{ rating: 'desc' }, { games: 'desc' }],
      take: 25,
    });
    return {
      category: pool,
      players: rows.map((row, index) => ({
        rank: index + 1,
        displayName: row.user.displayName,
        avatar: row.user.avatar,
        handle: row.user.profileVisibility === 'public' ? row.user.handle : null,
        rating: Math.round(row.rating),
        gamesPlayed: row.games,
      })),
    };
  }

  /** Guard against a deleted account leaving a live session. */
  async assertAccount(userId: string): Promise<void> {
    const account = await this.prisma.account.findUnique({ where: { userId } });
    if (!account) throw unauthorized();
  }
}
