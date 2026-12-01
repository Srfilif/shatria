/**
 * moves.js — Move generation.
 *
 * This module produces *pseudo-legal* moves (moves that follow piece
 * movement rules). rules.js then filters out the ones that would leave the
 * mover's own king in check — only those filtered moves are fully legal.
 */

import { FILES, RANKS, indexToSquare } from './board.js';

/** Promotion choices offered when a pawn reaches the last rank. */
export const PROMOTION_PIECES = ['q', 'r', 'b', 'n'];

/** Delta-based attack patterns (a "ray" slides until blocked). */
const RAYS = {
  rook: [[-1, 0], [1, 0], [0, -1], [0, 1]],
  bishop: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
};
RAYS.queen = [...RAYS.rook, ...RAYS.bishop];

/** Single-step (non-sliding) offsets. */
const KNIGHT_STEPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

/**
 * A move is a plain object:
 * { from, to, piece, color, captured?, capturedIndex?, promotion?,
 *   flags: { enPassant?, castleK?, castleQ?, doublePawn? } }
 */

function onBoard(rank, file) {
  return rank >= 0 && rank < 8 && file >= 0 && file < 8;
}

function idx(rank, file) {
  return rank * 8 + file;
}

/**
 * Generate all pseudo-legal moves for `pos` (the side to move is pos.turn).
 */
export function generateMoves(pos) {
  const moves = [];
  const { board, turn } = pos;

  for (let i = 0; i < 64; i++) {
    const piece = board[i];
    if (!piece || piece.color !== turn) continue;
    const rank = Math.floor(i / 8);
    const file = i % 8;

    switch (piece.type) {
      case 'p': generatePawnMoves(pos, i, rank, file, moves); break;
      case 'n': generateStepMoves(pos, i, rank, file, KNIGHT_STEPS, false, moves); break;
      case 'b': generateRayMoves(pos, i, rank, file, RAYS.bishop, moves); break;
      case 'r': generateRayMoves(pos, i, rank, file, RAYS.rook, moves); break;
      case 'q': generateRayMoves(pos, i, rank, file, RAYS.queen, moves); break;
      case 'k': generateKingMoves(pos, i, rank, file, moves); break;
    }
  }
  return moves;
}

function generatePawnMoves(pos, from, rank, file, moves) {
  const { board, turn, epSquare } = pos;
  const dir = turn === 'w' ? -1 : 1;       // white moves up (towards rank 8)
  const startRank = turn === 'w' ? 6 : 1;
  const promoRank = turn === 'w' ? 0 : 7;

  const one = idx(rank + dir, file);
  if (onBoard(rank + dir, file) && !board[one]) {
    pushPawnMove(moves, from, one, pos, rank + dir === promoRank);
    // Double step from the starting rank.
    if (rank === startRank) {
      const two = idx(rank + 2 * dir, file);
      if (!board[two]) {
        moves.push({
          from, to: two, piece: 'p', color: turn,
          flags: { doublePawn: true },
        });
      }
    }
  }

  // Diagonal captures.
  for (const df of [-1, 1]) {
    const r = rank + dir;
    const f = file + df;
    if (!onBoard(r, f)) continue;
    const target = idx(r, f);
    const victim = board[target];
    if (victim && victim.color !== turn) {
      pushPawnMove(moves, from, target, pos, r === promoRank);
    } else if (!victim && epSquare && indexToSquare(target) === epSquare) {
      // En passant: capture the pawn that just double-stepped, which sits
      // *beside* the target square, not on it.
      const capturedIndex = idx(rank, f);
      moves.push({
        from, to: target, piece: 'p', color: turn,
        captured: 'p', capturedIndex,
        flags: { enPassant: true },
      });
    }
  }
}

function pushPawnMove(moves, from, to, pos, isPromotion) {
  const victim = pos.board[to];
  if (isPromotion) {
    for (const promotion of PROMOTION_PIECES) {
      moves.push({
        from, to, piece: 'p', color: pos.turn,
        captured: victim ? victim.type : undefined,
        promotion,
        flags: {},
      });
    }
  } else {
    moves.push({
      from, to, piece: 'p', color: pos.turn,
      captured: victim ? victim.type : undefined,
      flags: {},
    });
  }
}

function generateStepMoves(pos, from, rank, file, steps, slides, moves) {
  const { board, turn } = pos;
  for (const [dr, df] of steps) {
    const r = rank + dr;
    const f = file + df;
    if (!onBoard(r, f)) continue;
    const target = idx(r, f);
    const victim = board[target];
    if (!victim) {
      moves.push({ from, to: target, piece: board[from].type, color: turn, flags: {} });
    } else if (victim.color !== turn) {
      moves.push({
        from, to: target, piece: board[from].type, color: turn,
        captured: victim.type, flags: {},
      });
    }
  }
}

function generateRayMoves(pos, from, rank, file, rays, moves) {
  const { board, turn } = pos;
  for (const [dr, df] of rays) {
    let r = rank + dr;
    let f = file + df;
    while (onBoard(r, f)) {
      const target = idx(r, f);
      const victim = board[target];
      if (!victim) {
        moves.push({ from, to: target, piece: board[from].type, color: turn, flags: {} });
      } else {
        if (victim.color !== turn) {
          moves.push({
            from, to: target, piece: board[from].type, color: turn,
            captured: victim.type, flags: {},
          });
        }
        break; // a sliding piece cannot jump over anything
      }
      r += dr;
      f += df;
    }
  }
}

function generateKingMoves(pos, from, rank, file, moves) {
  generateStepMoves(pos, from, rank, file, KING_STEPS, false, moves);

  // Castling: king and rook must not have moved (tracked via castling
  // rights), the squares between them must be empty, and rules.js will
  // additionally verify the king is not passing through check.
  const { board, castling, turn } = pos;
  if (turn === 'w' && from === 60) {
    if (castling.includes('K') && !board[61] && !board[62] && board[63]?.type === 'r') {
      moves.push({ from: 60, to: 62, piece: 'k', color: 'w', flags: { castleK: true } });
    }
    if (castling.includes('Q') && !board[59] && !board[58] && !board[57] && board[56]?.type === 'r') {
      moves.push({ from: 60, to: 58, piece: 'k', color: 'w', flags: { castleQ: true } });
    }
  } else if (turn === 'b' && from === 4) {
    if (castling.includes('k') && !board[5] && !board[6] && board[7]?.type === 'r') {
      moves.push({ from: 4, to: 6, piece: 'k', color: 'b', flags: { castleK: true } });
    }
    if (castling.includes('q') && !board[3] && !board[2] && !board[1] && board[0]?.type === 'r') {
      moves.push({ from: 4, to: 2, piece: 'k', color: 'b', flags: { castleQ: true } });
    }
  }
}

/**
 * Human-readable coordinate notation, e.g. "e2→e4".
 */
export function moveToCoordinate(move) {
  return `${indexToSquare(move.from)}→${indexToSquare(move.to)}${move.promotion ? '=' + move.promotion.toUpperCase() : ''}`;
}

/**
 * Standard Algebraic Notation (SAN), e.g. "Nxf3+", computed *before* the
 * move is applied. Needs the position to disambiguate identical pieces.
 */
export function moveToSan(move, pos, allMoves) {
  if (move.flags?.castleK) return 'O-O';
  if (move.flags?.castleQ) return 'O-O-O';
  const moves = allMoves || generateMoves(pos);
  const to = indexToSquare(move.to);

  if (move.piece === 'p') {
    let san = move.captured
      ? `${FILES[move.from % 8]}x${to}`
      : to;
    if (move.promotion) san += `=${move.promotion.toUpperCase()}`;
    return san;
  }

  // Disambiguation: if another piece of the same type can reach the square,
  // prefix with file (then rank) so the notation is unambiguous.
  const others = moves.filter(m =>
    m.piece === move.piece && m.to === move.to && m.from !== move.from
  );
  let disambiguator = '';
  if (others.length) {
    const sameFile = others.some(m => m.from % 8 === move.from % 8);
    const sameRank = others.some(m => Math.floor(m.from / 8) === Math.floor(move.from / 8));
    if (!sameFile) disambiguator = FILES[move.from % 8];
    else if (!sameRank) disambiguator = RANKS[Math.floor(move.from / 8)];
    else disambiguator = indexToSquare(move.from);
  }

  let san = move.piece.toUpperCase() + disambiguator;
  san += move.captured ? 'x' + to : to;
  return san;
}
