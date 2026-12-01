import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ApiError } from '../common/api-error';
import { levelFromXp } from '../domain/economy';
import { LEADERBOARD_ORDER, parseCategory } from '../domain/leaderboard';
import { PrismaService } from '../prisma/prisma.service';
import { RoomsService } from '../rooms/rooms.service';
import { parseHandle } from './handles';
import { NotificationsService } from './notifications.service';

const MAX_FRIENDS = 200;
const MAX_OUTGOING = 50;
const SEARCH_LIMIT_PER_MINUTE = 30;

type CardUser = {
  handle: string | null;
  profileVisibility: string;
  displayName: string;
  avatar: string;
  account: { xp: number; rating: number } | null;
};

const CARD_SELECT = {
  handle: true,
  profileVisibility: true,
  displayName: true,
  avatar: true,
  account: { select: { xp: true, rating: true } },
} as const;

/** What one player may see about another in the friends area. Never the email. */
function card(user: CardUser) {
  return {
    handle: user.profileVisibility === 'public' ? user.handle : null,
    displayName: user.displayName,
    avatar: user.avatar,
    level: levelFromXp(user.account?.xp ?? 0),
    rating: user.account?.rating ?? 800,
  };
}

const notFound = () => new ApiError(404, 'user_not_found', 'No player with that username.');

@Injectable()
export class FriendsService {
  private readonly searches = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly rooms: RoomsService,
  ) {}

  private async who(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { displayName: true, avatar: true, handle: true, profileVisibility: true },
    });
    return {
      fromId: userId,
      fromName: user?.displayName ?? 'Player',
      fromAvatar: user?.avatar ?? '♟',
      fromHandle: user?.profileVisibility === 'public' ? user.handle : null,
    };
  }

  /** One row ever exists between two players, whichever side asked first. */
  private between(a: string, b: string) {
    return { OR: [{ requesterId: a, addresseeId: b }, { requesterId: b, addresseeId: a }] };
  }

  async list(userId: string) {
    const rows = await this.prisma.friendship.findMany({
      where: { OR: [{ requesterId: userId }, { addresseeId: userId }] },
      orderBy: { updatedAt: 'desc' },
      include: {
        requester: { select: CARD_SELECT },
        addressee: { select: CARD_SELECT },
      },
    });
    const friends: unknown[] = [];
    const incoming: unknown[] = [];
    const outgoing: unknown[] = [];
    const blocked: unknown[] = [];
    for (const row of rows) {
      const mine = row.requesterId === userId;
      const other = mine ? row.addressee : row.requester;
      const entry = { id: row.id, user: card(other), at: row.updatedAt };
      if (row.status === 'accepted') friends.push(entry);
      else if (row.status === 'pending') (mine ? outgoing : incoming).push(entry);
      else if (row.status === 'blocked' && mine) blocked.push(entry); // the blocked side sees nothing
    }
    return { friends, incoming, outgoing, blocked };
  }

  /** Find players by username prefix. Only players with a public profile are findable. */
  async search(userId: string, query: string) {
    this.throttle(userId);
    const q = (query || '').trim().toLowerCase().replace(/^@/, '');
    if (!/^[a-z0-9_]{3,20}$/.test(q)) return { players: [] };
    const found = await this.prisma.user.findMany({
      where: {
        handle: { startsWith: q },
        profileVisibility: 'public',
        id: { not: userId },
        // Hide anyone who blocked me, and anyone I blocked.
        NOT: {
          OR: [
            { sentFriendships: { some: { addresseeId: userId, status: 'blocked' } } },
            { receivedFriendships: { some: { requesterId: userId, status: 'blocked' } } },
          ],
        },
      },
      select: { id: true, ...CARD_SELECT },
      orderBy: { handle: 'asc' },
      take: 8,
    });
    const rels = await this.prisma.friendship.findMany({
      where: { OR: [{ requesterId: userId, addresseeId: { in: found.map(u => u.id) } }, { addresseeId: userId, requesterId: { in: found.map(u => u.id) } }] },
    });
    return {
      players: found.map(user => {
        const rel = rels.find(r => r.requesterId === user.id || r.addresseeId === user.id);
        return {
          ...card(user),
          relation: !rel ? 'none' : rel.status === 'accepted' ? 'friend' : rel.requesterId === userId ? 'requested' : 'incoming',
        };
      }),
    };
  }

  async request(userId: string, handleInput: string) {
    let handle: string;
    try {
      handle = parseHandle(handleInput || '');
    } catch {
      throw notFound();
    }
    const target = await this.prisma.user.findUnique({ where: { handle } });
    // Same answer for "does not exist", "private" and "blocked you": nothing to probe.
    if (!target || target.id === userId || target.profileVisibility !== 'public') throw notFound();

    const result = await this.prisma.$transaction(async tx => {
      const existing = await tx.friendship.findFirst({ where: this.between(userId, target.id) });
      if (existing?.status === 'blocked') throw notFound();
      if (existing?.status === 'accepted') throw new ApiError(409, 'already_friends', 'You are already friends.');
      if (existing && existing.requesterId === userId) {
        throw new ApiError(409, 'request_exists', 'You already sent a request to this player.');
      }
      if (existing) {
        // They asked me first: asking back is accepting.
        await tx.friendship.update({ where: { id: existing.id }, data: { status: 'accepted', updatedAt: new Date() } });
        return { id: existing.id, status: 'accepted' as const, notify: 'friend_accepted' as const };
      }
      const [outgoing, mine] = await Promise.all([
        tx.friendship.count({ where: { requesterId: userId, status: 'pending' } }),
        tx.friendship.count({ where: { status: 'accepted', OR: [{ requesterId: userId }, { addresseeId: userId }] } }),
      ]);
      if (outgoing >= MAX_OUTGOING) throw new ApiError(429, 'too_many_requests', 'Too many pending requests.');
      if (mine >= MAX_FRIENDS) throw new ApiError(409, 'friend_limit', 'Your friends list is full.');
      const now = new Date();
      const row = await tx.friendship.create({
        data: { id: randomUUID(), requesterId: userId, addresseeId: target.id, status: 'pending', createdAt: now, updatedAt: now },
      });
      return { id: row.id, status: 'pending' as const, notify: 'friend_request' as const };
    });
    // Notifications are best effort: a failure must never undo the friendship.
    const { notify, ...answer } = result;
    await this.notifications
      .notify(target.id, notify, { ...(await this.who(userId)), friendshipId: answer.id })
      .catch(() => undefined);
    return answer;
  }

  private async rowFor(userId: string, id: string) {
    const row = await this.prisma.friendship.findUnique({ where: { id } });
    if (!row || (row.requesterId !== userId && row.addresseeId !== userId)) throw notFound();
    return row;
  }

  async accept(userId: string, id: string) {
    const row = await this.rowFor(userId, id);
    if (row.addresseeId !== userId || row.status !== 'pending') throw notFound();
    await this.prisma.friendship.update({ where: { id }, data: { status: 'accepted', updatedAt: new Date() } });
    await this.notifications
      .notify(row.requesterId, 'friend_accepted', { ...(await this.who(userId)), friendshipId: id })
      .catch(() => undefined);
    return { ok: true };
  }

  /** Decline (addressee), cancel (requester) or unfriend (either): the row simply goes away. */
  async remove(userId: string, id: string) {
    const row = await this.rowFor(userId, id);
    // A block can only be lifted by the player who set it.
    if (row.status === 'blocked' && row.requesterId !== userId) throw notFound();
    await this.prisma.friendship.delete({ where: { id } });
  }

  /** Create a game and tell a friend about it. One challenge per friend per minute. */
  async challenge(userId: string, id: string, input: { color?: string; baseSec?: number; incSec?: number; rated?: boolean }) {
    const row = await this.rowFor(userId, id);
    if (row.status !== 'accepted') throw notFound();
    const friendId = row.requesterId === userId ? row.addresseeId : row.requesterId;
    const recent = await this.prisma.notification.count({
      where: {
        userId: friendId,
        kind: 'challenge',
        createdAt: { gt: new Date(Date.now() - 60_000) },
        data: { path: ['fromId'], equals: userId },
      },
    });
    if (recent > 0) throw new ApiError(429, 'challenge_cooldown', 'Wait a minute before challenging this friend again.');
    const room = await this.rooms.create(userId, input);
    await this.notifications
      .notify(friendId, 'challenge', {
        ...(await this.who(userId)),
        roomCode: room.code,
        baseSec: room.timeControl.baseMs / 1000,
        incSec: room.timeControl.incMs / 1000,
      })
      .catch(() => undefined);
    return room;
  }

  async block(userId: string, id: string) {
    const row = await this.rowFor(userId, id);
    if (row.status === 'blocked') return { ok: true };
    const other = row.requesterId === userId ? row.addresseeId : row.requesterId;
    await this.prisma.$transaction([
      this.prisma.friendship.delete({ where: { id } }),
      this.prisma.friendship.create({
        data: { id: randomUUID(), requesterId: userId, addresseeId: other, status: 'blocked', createdAt: new Date(), updatedAt: new Date() },
      }),
    ]);
    return { ok: true };
  }

  /** Ranking among me and my accepted friends. Friends already agreed to see each other. */
  async leaderboard(userId: string, categoryInput?: string) {
    const category = parseCategory(categoryInput);
    const rows = await this.prisma.friendship.findMany({
      where: { status: 'accepted', OR: [{ requesterId: userId }, { addresseeId: userId }] },
      select: { requesterId: true, addresseeId: true },
    });
    const ids = new Set([userId, ...rows.map(r => (r.requesterId === userId ? r.addresseeId : r.requesterId))]);
    const accounts = await this.prisma.account.findMany({
      where: { userId: { in: [...ids] } },
      include: { user: { select: CARD_SELECT } },
      orderBy: [...LEADERBOARD_ORDER[category]],
    });
    return {
      category,
      players: accounts.map((row, index) => ({
        rank: index + 1,
        me: row.userId === userId,
        ...card(row.user),
        rating: row.rating,
        tacticsRating: row.tacticsRating,
        xp: row.xp,
        streakBest: row.streakBest,
        wins: row.wins,
      })),
    };
  }

  private throttle(userId: string) {
    const now = Date.now();
    const recent = (this.searches.get(userId) ?? []).filter(at => now - at < 60_000);
    if (recent.length >= SEARCH_LIMIT_PER_MINUTE) {
      throw new ApiError(429, 'rate_limited', 'Too many searches. Wait a minute.');
    }
    recent.push(now);
    this.searches.set(userId, recent);
  }
}
