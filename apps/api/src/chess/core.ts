/**
 * core.ts — Typed bridge to the shared rules engine (packages/chess-core).
 *
 * The engine is plain ESM JavaScript shared with the web client; Node loads it
 * from CommonJS with require(). The server always re-runs every move through
 * it, so the client is never a source of truth for legality or results.
 */

/* eslint-disable @typescript-eslint/no-require-imports */
const gameModule = require('@chess-ai-lab/chess-core/game');
const notation = require('@chess-ai-lab/chess-core/notation');

export interface EngineStatus {
  over: boolean;
  result: 'playing' | 'checkmate' | 'stalemate' | 'fiftyMove' | 'threefold' | 'insufficientMaterial';
  winner: 'w' | 'b' | null;
  inCheck: boolean;
}

export interface EngineGame {
  state: { turn: 'w' | 'b' };
  status: EngineStatus;
  makeMove(move: unknown): { ok: boolean; san?: string; reason?: string };
  toFen(): string;
}

export interface PlayedMove {
  uci: string;
  san: string;
}

export function newGame(): EngineGame {
  return new gameModule.ChessGame();
}

/** Rebuild a game from stored moves. Returns null if the history is corrupt. */
export function replay(moves: PlayedMove[]): EngineGame | null {
  const game = newGame();
  for (const played of moves) {
    const move = notation.findMoveByUci(game.state, played.uci);
    if (!move || !game.makeMove(move).ok) return null;
  }
  return game;
}

/** Apply a UCI move. Returns the SAN, or null when it is not legal here. */
export function playUci(game: EngineGame, uci: string): string | null {
  const move = notation.findMoveByUci(game.state, uci);
  if (!move) return null;
  const result = game.makeMove(move);
  return result.ok && result.san ? result.san : null;
}

export function buildPgn(input: { headers: Record<string, string>; sans: string[]; result: string }): string {
  return notation.buildPgn(input);
}
