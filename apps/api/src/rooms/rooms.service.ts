import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Room } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { ApiError } from '../common/api-error';
import { buildPgn, playUci, replay, type PlayedMove } from '../chess/core';
import { DEFAULT_GLICKO, PROVISIONAL_RD, poolFor, updateRating } from '../domain/glicko2';
import { PrismaService } from '../prisma/prisma.service';

type Color = 'w' | 'b';
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_OPEN_ROOMS = 3;
const WAITING_TTL_MS = 60 * 60 * 1000;
/** Fewer plies than this and a game is too short to move ratings (stops abort farming). */
const MIN_RATED_PLIES = 4;
const MIN_BASE_SEC = 15;
const MAX_BASE_SEC = 3 * 60 * 60;
const MAX_INC_SEC = 60;

const RESULTS = { w: '1-0', b: '0-1', draw: '1/2-1/2' } as const;
const DRAW_REASONS: Record<string, string> = {
  stalemate: 'stalemate',
  fiftyMove: 'fiftyMove',
  threefold: 'threefold',
  insufficientMaterial: 'insufficientMaterial',
};

const other = (color: Color): Color => (color === 'w' ? 'b' : 'w');
const badState = (code: string, message: string) => new ApiError(409, code, message);

interface Subscriber {
  res: Response;
  userId: string;
}

@Injectable()
export class RoomsService implements OnModuleInit, OnModuleDestroy {
  private readonly subscribers = new Map<string, Set<Subscriber>>();
  private readonly flagTimers = new Map<string, NodeJS.Timeout>();
  private sweeper?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    // After a restart, active games keep their clocks: re-arm the flag timers.
    const active = await this.prisma.room.findMany({ where: { status: 'active' } });
    for (const room of active) this.armFlag(room);
    this.sweeper = setInterval(() => void this.sweepWaiting().catch(() => undefined), 10 * 60 * 1000);
    this.sweeper.unref();
  }

  onModuleDestroy() {
    if (this.sweeper) clearInterval(this.sweeper);
    for (const timer of this.flagTimers.values()) clearTimeout(timer);
    for (const set of this.subscribers.values()) for (const sub of set) sub.res.end();
    this.subscribers.clear();
  }

  // ---- queries ------------------------------------------------------------

  async create(userId: string, input: { color?: string; baseSec?: number; incSec?: number; rated?: boolean }) {
    const baseSec = Math.round(Number(input.baseSec ?? 600));
    const incSec = Math.round(Number(input.incSec ?? 0));
    if (!(baseSec >= MIN_BASE_SEC && baseSec <= MAX_BASE_SEC) || !(incSec >= 0 && incSec <= MAX_INC_SEC)) {
      throw new ApiError(400, 'invalid_time_control', 'Choose a time control between 15 s and 3 h, with up to 60 s increment.');
    }
    const color: Color =
      input.color === 'w' || input.color === 'b' ? input.color : Math.random() < 0.5 ? 'w' : 'b';

    const open = await this.prisma.room.count({
      where: { status: { in: ['waiting', 'active'] }, OR: [{ hostId: userId }, { guestId: userId }] },
    });
    if (open >= MAX_OPEN_ROOMS) {
      throw new ApiError(409, 'too_many_rooms', 'Finish or cancel one of your open games first.');
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const now = new Date();
        const room = await this.prisma.room.create({
          data: {
            id: randomUUID(),
            code: this.newCode(),
            hostId: userId,
            hostColor: color,
            baseMs: baseSec * 1000,
            incMs: incSec * 1000,
            rated: input.rated !== false,
            whiteMs: baseSec * 1000,
            blackMs: baseSec * 1000,
            createdAt: now,
            updatedAt: now,
          },
        });
        return this.view(room, userId);
      } catch (error) {
        if ((error as { code?: string }).code !== 'P2002') throw error; // code collision: retry
      }
    }
    throw new ApiError(500, 'room_code', 'Could not create a room. Try again.');
  }

  async mine(userId: string) {
    const rooms = await this.prisma.room.findMany({
      where: { status: { in: ['waiting', 'active'] }, OR: [{ hostId: userId }, { guestId: userId }] },
      orderBy: { updatedAt: 'desc' },
    });
    return { rooms: await Promise.all(rooms.map(room => this.view(room, userId))) };
  }

  async get(code: string, userId: string) {
    const room = await this.load(code);
    return this.view(await this.settleClock(room), userId);
  }

  async join(code: string, userId: string) {
    const room = await this.load(code);
    if (room.hostId === userId || room.guestId === userId) return this.view(room, userId);
    if (room.status !== 'waiting' || room.guestId) throw badState('room_full', 'This game already has two players.');
    const open = await this.prisma.room.count({
      where: { status: { in: ['waiting', 'active'] }, OR: [{ hostId: userId }, { guestId: userId }] },
    });
    if (open >= MAX_OPEN_ROOMS) throw new ApiError(409, 'too_many_rooms', 'Finish or cancel one of your open games first.');
    const now = new Date();
    const updated = await this.save(room, { guestId: userId, status: 'active', startedAt: now, turnStartedAt: now });
    this.armFlag(updated);
    return this.publish(updated, userId);
  }

  // ---- actions ------------------------------------------------------------

  async move(code: string, userId: string, uci: string, clientPly?: number) {
    const loaded = await this.load(code);
    const room = await this.settleClock(loaded);
    const seat = this.seat(room, userId);
    if (!seat) throw new ApiError(403, 'not_a_player', 'You are not playing in this game.');
    // A move that arrives after the flag fell is not played: the player gets the final state.
    if (loaded.status === 'active' && room.status === 'finished') return this.view(room, userId);
    if (room.status !== 'active') throw badState('not_active', 'This game is not in progress.');

    const moves = room.moves as unknown as PlayedMove[];
    if (clientPly != null && clientPly !== moves.length) {
      throw badState('out_of_sync', 'Your board is out of date. Reloading.');
    }
    const game = replay(moves);
    if (!game) throw new ApiError(500, 'corrupt_game', 'This game cannot continue.');
    if (game.state.turn !== seat) throw badState('not_your_turn', 'It is not your turn.');

    // Clock: nothing runs until each side has moved once.
    const now = Date.now();
    const elapsed = moves.length >= 2 && room.turnStartedAt ? now - room.turnStartedAt.getTime() : 0;
    const remaining = (seat === 'w' ? room.whiteMs : room.blackMs) - elapsed;
    if (remaining <= 0) {
      return this.view(await this.finish(room, { winner: other(seat), reason: 'timeout', clock: { [seat]: 0 } }), userId);
    }

    const san = playUci(game, uci);
    if (!san) throw new ApiError(400, 'illegal_move', 'That move is not legal.');

    const next = [...moves, { uci, san }];
    const clockAfter = remaining + (moves.length >= 2 ? room.incMs : 0);
    const patch = {
      moves: next as unknown as object,
      whiteMs: seat === 'w' ? clockAfter : room.whiteMs,
      blackMs: seat === 'b' ? clockAfter : room.blackMs,
      turnStartedAt: new Date(now),
      drawOfferBy: null,
    };

    const status = game.status;
    if (status.over) {
      const saved = await this.save(room, patch);
      const winner = status.result === 'checkmate' ? status.winner : null;
      return this.view(await this.finish(saved, { winner, reason: winner ? 'checkmate' : DRAW_REASONS[status.result] ?? 'draw' }), userId);
    }
    const saved = await this.save(room, patch);
    this.armFlag(saved);
    return this.publish(saved, userId);
  }

  async resign(code: string, userId: string) {
    const room = await this.settleClock(await this.load(code));
    const seat = this.activeSeat(room, userId);
    if ((room.moves as unknown[]).length < 2) return this.abortRoom(room, userId);
    return this.view(await this.finish(room, { winner: other(seat), reason: 'resign' }), userId);
  }

  async abort(code: string, userId: string) {
    const room = await this.load(code);
    if (room.hostId !== userId && room.guestId !== userId) throw new ApiError(403, 'not_a_player', 'You are not in this game.');
    return this.abortRoom(room, userId);
  }

  async offerDraw(code: string, userId: string) {
    const room = await this.settleClock(await this.load(code));
    const seat = this.activeSeat(room, userId);
    if (room.drawOfferBy === other(seat)) {
      return this.view(await this.finish(room, { winner: null, reason: 'agreement' }), userId);
    }
    return this.publish(await this.save(room, { drawOfferBy: seat }), userId);
  }

  async answerDraw(code: string, userId: string, accept: boolean) {
    const room = await this.settleClock(await this.load(code));
    const seat = this.activeSeat(room, userId);
    if (room.drawOfferBy !== other(seat)) throw badState('no_offer', 'There is no draw offer to answer.');
    if (accept) return this.view(await this.finish(room, { winner: null, reason: 'agreement' }), userId);
    return this.publish(await this.save(room, { drawOfferBy: null }), userId);
  }

  // ---- live stream --------------------------------------------------------

  async subscribe(code: string, userId: string, res: Response) {
    const room = await this.settleClock(await this.load(code));
    res.status(200).set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    const sub: Subscriber = { res, userId };
    const set = this.subscribers.get(room.code) ?? new Set<Subscriber>();
    set.add(sub);
    this.subscribers.set(room.code, set);

    res.write(`retry: 2000\ndata: ${JSON.stringify(await this.view(room, userId))}\n\n`);
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 25_000);
    res.on('close', () => {
      clearInterval(heartbeat);
      set.delete(sub);
      if (!set.size) this.subscribers.delete(room.code);
    });
  }

  // ---- internals ----------------------------------------------------------

  private newCode(): string {
    const bytes = randomBytes(6);
    return Array.from(bytes, byte => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
  }

  private async load(codeInput: string): Promise<Room> {
    const code = (codeInput || '').trim().toUpperCase();
    const room = /^[A-Z0-9]{6}$/.test(code) ? await this.prisma.room.findUnique({ where: { code } }) : null;
    if (!room) throw new ApiError(404, 'room_not_found', 'That game does not exist.');
    return room;
  }

  private seat(room: Room, userId: string): Color | null {
    if (room.hostId === userId) return room.hostColor as Color;
    if (room.guestId === userId) return other(room.hostColor as Color);
    return null;
  }

  private activeSeat(room: Room, userId: string): Color {
    const seat = this.seat(room, userId);
    if (!seat) throw new ApiError(403, 'not_a_player', 'You are not playing in this game.');
    if (room.status !== 'active') throw badState('not_active', 'This game is not in progress.');
    return seat;
  }

  /** Optimistic write: fails with a conflict if someone else changed the room meanwhile. */
  private async save(room: Room, data: Record<string, unknown>): Promise<Room> {
    const result = await this.prisma.room.updateMany({
      where: { id: room.id, version: room.version },
      data: { ...data, version: { increment: 1 }, updatedAt: new Date() },
    });
    if (result.count !== 1) throw badState('conflict', 'The game changed at the same time. Try again.');
    return this.prisma.room.findUniqueOrThrow({ where: { id: room.id } });
  }

  /** If the side to move has run out of time, end the game now (lazy flag check). */
  private async settleClock(room: Room): Promise<Room> {
    if (room.status !== 'active' || !room.turnStartedAt) return room;
    const moves = room.moves as unknown[];
    if (moves.length < 2) return room;
    const turn: Color = moves.length % 2 === 0 ? 'w' : 'b';
    const left = (turn === 'w' ? room.whiteMs : room.blackMs) - (Date.now() - room.turnStartedAt.getTime());
    if (left > 0) return room;
    try {
      return await this.finish(room, { winner: other(turn), reason: 'timeout', clock: { [turn]: 0 } });
    } catch {
      return this.prisma.room.findUniqueOrThrow({ where: { id: room.id } });
    }
  }

  private armFlag(room: Room) {
    const existing = this.flagTimers.get(room.id);
    if (existing) clearTimeout(existing);
    this.flagTimers.delete(room.id);
    if (room.status !== 'active' || !room.turnStartedAt) return;
    const moves = room.moves as unknown[];
    if (moves.length < 2) return;
    const turn: Color = moves.length % 2 === 0 ? 'w' : 'b';
    const left = (turn === 'w' ? room.whiteMs : room.blackMs) - (Date.now() - room.turnStartedAt.getTime());
    const timer = setTimeout(() => {
      this.flagTimers.delete(room.id);
      void this.prisma.room
        .findUnique({ where: { id: room.id } })
        .then(fresh => (fresh ? this.settleClock(fresh) : null))
        .then(settled => settled && this.broadcast(settled))
        .catch(() => undefined);
    }, Math.max(0, left) + 50);
    timer.unref();
    this.flagTimers.set(room.id, timer);
  }

  private async abortRoom(room: Room, userId: string) {
    const moves = room.moves as unknown[];
    const waiting = room.status === 'waiting' && room.hostId === userId;
    const early = room.status === 'active' && moves.length < 2;
    if (!waiting && !early) throw badState('cannot_abort', 'This game can no longer be cancelled.');
    const saved = await this.save(room, { status: 'aborted', endedAt: new Date(), reason: 'aborted', turnStartedAt: null });
    this.armFlag(saved);
    return this.publish(saved, userId);
  }

  /** End a game: store the result, write both players' history and counters, notify. */
  private async finish(
    room: Room,
    outcome: { winner: Color | null; reason: string; clock?: Partial<Record<Color, number>> },
  ): Promise<Room> {
    const result = outcome.winner ? RESULTS[outcome.winner] : RESULTS.draw;
    const moves = room.moves as unknown as PlayedMove[];
    const guestId = room.guestId as string;
    const whiteId = room.hostColor === 'w' ? room.hostId : guestId;
    const blackId = room.hostColor === 'w' ? guestId : room.hostId;
    const users = await this.prisma.user.findMany({ where: { id: { in: [whiteId, blackId] } }, select: { id: true, displayName: true } });
    const name = (id: string) => users.find(u => u.id === id)?.displayName ?? 'Player';
    const now = new Date();
    const pgn = buildPgn({
      headers: {
        Event: 'Shatria online game',
        Site: 'shatria',
        Date: now.toISOString().slice(0, 10).replace(/-/g, '.'),
        White: name(whiteId),
        Black: name(blackId),
        Result: result,
        TimeControl: `${room.baseMs / 1000}+${room.incMs / 1000}`,
        Termination: outcome.reason,
      },
      sans: moves.map(m => m.san),
      result,
    });

    const finished = await this.prisma.$transaction(async tx => {
      // Online rating (Glicko-2, per time-control pool): both sides from their pre-game values.
      const pool = poolFor(room.baseMs, room.incMs);
      let ratingChange: Record<string, unknown> | null = null;
      const deltas: Record<Color, number> = { w: 0, b: 0 };
      if (room.rated && moves.length >= MIN_RATED_PLIES) {
        const rows = await tx.rating.findMany({ where: { userId: { in: [whiteId, blackId] }, pool } });
        const before = (id: string) => {
          const row = rows.find(r => r.userId === id);
          return row ? { rating: row.rating, rd: row.rd, vol: row.vol } : { ...DEFAULT_GLICKO };
        };
        const white = before(whiteId);
        const black = before(blackId);
        const scoreW = outcome.winner === null ? 0.5 : outcome.winner === 'w' ? 1 : 0;
        const after = {
          w: updateRating(white, [{ ...black, score: scoreW }]),
          b: updateRating(black, [{ ...white, score: 1 - scoreW }]),
        };
        for (const [id, color, was] of [[whiteId, 'w', white], [blackId, 'b', black]] as [string, Color, typeof white][]) {
          const next = after[color];
          const games = (rows.find(r => r.userId === id)?.games ?? 0) + 1;
          await tx.rating.upsert({
            where: { userId_pool: { userId: id, pool } },
            create: { userId: id, pool, rating: next.rating, rd: next.rd, vol: next.vol, games, updatedAt: new Date() },
            update: { rating: next.rating, rd: next.rd, vol: next.vol, games, updatedAt: new Date() },
          });
          deltas[color] = Math.round(next.rating) - Math.round(was.rating);
        }
        ratingChange = {
          pool,
          w: { before: Math.round(white.rating), after: Math.round(after.w.rating) },
          b: { before: Math.round(black.rating), after: Math.round(after.b.rating) },
        };
      }
      const updated = await tx.room.updateMany({
        where: { id: room.id, version: room.version, status: 'active' },
        data: {
          status: 'finished',
          result,
          reason: outcome.reason,
          endedAt: now,
          turnStartedAt: null,
          drawOfferBy: null,
          ratingChange: (ratingChange ?? undefined) as object | undefined,
          whiteMs: outcome.clock?.w ?? room.whiteMs,
          blackMs: outcome.clock?.b ?? room.blackMs,
          version: { increment: 1 },
          updatedAt: now,
        },
      });
      if (updated.count !== 1) throw badState('conflict', 'The game changed at the same time. Try again.');

      for (const [id, color] of [[whiteId, 'w'], [blackId, 'b']] as [string, Color][]) {
        const outcomeFor = outcome.winner === null ? 'draw' : outcome.winner === color ? 'win' : 'loss';
        await tx.game.create({
          data: {
            id: `${room.id}:${color}`,
            userId: id,
            mode: 'pvp',
            outcome: outcomeFor,
            opponent: name(color === 'w' ? blackId : whiteId),
            playerColor: color,
            moves: moves.length,
            pgn,
            ratingDelta: deltas[color],
            createdAt: now,
          },
        });
        await tx.account.update({
          where: { userId: id },
          data: {
            gamesPlayed: { increment: 1 },
            wins: { increment: outcomeFor === 'win' ? 1 : 0 },
            losses: { increment: outcomeFor === 'loss' ? 1 : 0 },
            draws: { increment: outcomeFor === 'draw' ? 1 : 0 },
            updatedAt: now,
          },
        });
      }
      return tx.room.findUniqueOrThrow({ where: { id: room.id } });
    });

    this.armFlag(finished);
    await this.broadcast(finished);
    return finished;
  }

  private async sweepWaiting() {
    const stale = await this.prisma.room.findMany({
      where: { status: 'waiting', createdAt: { lt: new Date(Date.now() - WAITING_TTL_MS) } },
    });
    for (const room of stale) {
      const saved = await this.save(room, { status: 'aborted', reason: 'expired', endedAt: new Date() }).catch(() => null);
      if (saved) await this.broadcast(saved);
    }
  }

  private async publish(room: Room, viewerId: string) {
    await this.broadcast(room);
    return this.view(room, viewerId);
  }

  private async broadcast(room: Room) {
    const set = this.subscribers.get(room.code);
    if (!set?.size) return;
    for (const sub of [...set]) {
      try {
        sub.res.write(`data: ${JSON.stringify(await this.view(room, sub.userId))}\n\n`);
      } catch {
        set.delete(sub);
      }
    }
  }

  /** The state every client renders. `clocks.serverNow` lets clients correct for clock skew. */
  private async view(room: Room, viewerId: string) {
    const ids = [room.hostId, room.guestId].filter((id): id is string => Boolean(id));
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, displayName: true, avatar: true, handle: true, profileVisibility: true },
    });
    const pool = poolFor(room.baseMs, room.incMs);
    const ratings = await this.prisma.rating.findMany({ where: { userId: { in: ids }, pool } });
    const player = (id: string | null) => {
      const user = id ? users.find(u => u.id === id) : null;
      const online = id ? ratings.find(r => r.userId === id) : null;
      return user
        ? {
            displayName: user.displayName,
            avatar: user.avatar,
            handle: user.profileVisibility === 'public' ? user.handle : null,
            rating: Math.round(online?.rating ?? DEFAULT_GLICKO.rating),
            provisional: !online || online.rd > PROVISIONAL_RD,
          }
        : null;
    };
    const hostColor = room.hostColor as Color;
    const moves = room.moves as unknown as PlayedMove[];
    const game = replay(moves);
    const turn: Color = moves.length % 2 === 0 ? 'w' : 'b';
    const running = room.status === 'active' && moves.length >= 2 && room.turnStartedAt ? turn : null;
    const elapsed = running && room.turnStartedAt ? Date.now() - room.turnStartedAt.getTime() : 0;
    const me: Color | null = this.seat(room, viewerId);

    return {
      code: room.code,
      status: room.status,
      rated: room.rated,
      pool,
      ratingChange: room.ratingChange,
      result: room.result,
      reason: room.reason,
      me,
      isHost: room.hostId === viewerId,
      players: { [hostColor]: player(room.hostId), [other(hostColor)]: player(room.guestId) } as Record<Color, ReturnType<typeof player>>,
      timeControl: { baseMs: room.baseMs, incMs: room.incMs },
      fen: game ? game.toFen() : null,
      turn,
      moves,
      clocks: {
        w: Math.max(0, room.whiteMs - (running === 'w' ? elapsed : 0)),
        b: Math.max(0, room.blackMs - (running === 'b' ? elapsed : 0)),
        running,
        serverNow: Date.now(),
      },
      drawOffer: room.drawOfferBy,
      createdAt: room.createdAt,
    };
  }
}
