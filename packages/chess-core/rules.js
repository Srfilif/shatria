/**
 * rules.js — Legality filtering and game-state detection.
 *
 * moves.js generates pseudo-legal moves; this module answers the questions
 * "is this move actually allowed?" and "is the game over?".
 */

import { parseFen, toFen, indexToSquare, PIECE_VALUES } from './board.js';
import { generateMoves } from './moves.js';

/** Build a lightweight state object consumed by the move generator. */
function toPos(gameState) {
  return {
    board: gameState.board,
    turn: gameState.turn,
    castling: gameState.castling,
    epSquare: gameState.epSquare,
    halfmove: gameState.halfmove,
    fullmove: gameState.fullmove,
  };
}

/** Find the board index of `color`'s king (or -1, should not happen). */
export function findKing(board, color) {
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.type === 'k' && p.color === color) return i;
  }
  return -1;
}

/**
 * Is `color`'s king attacked by any enemy piece on this board?
 * Works on raw board arrays so it can evaluate "what if" boards too.
 */
export function isSquareAttackedBy(board, squareIndex, byColor) {
  const rank = Math.floor(squareIndex / 8);
  const file = squareIndex % 8;

  // Pawn attacks: a white pawn attacks diagonally upwards, so a square is
  // attacked by a white pawn sitting one rank BELOW it.
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const df of [-1, 1]) {
    const r = rank + pawnDir;
    const f = file + df;
    if (r >= 0 && r < 8 && f >= 0 && f < 8) {
      const p = board[r * 8 + f];
      if (p && p.type === 'p' && p.color === byColor) return true;
    }
  }

  // Knight attacks.
  const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  for (const [dr, df] of KNIGHT) {
    const r = rank + dr, f = file + df;
    if (r < 0 || r >= 8 || f < 0 || f >= 8) continue;
    const p = board[r * 8 + f];
    if (p && p.type === 'n' && p.color === byColor) return true;
  }

  // King adjacency (relevant when evaluating illegal king steps).
  const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  for (const [dr, df] of KING) {
    const r = rank + dr, f = file + df;
    if (r < 0 || r >= 8 || f < 0 || f >= 8) continue;
    const p = board[r * 8 + f];
    if (p && p.type === 'k' && p.color === byColor) return true;
  }

  // Sliding attacks: rook/queen along ranks & files, bishop/queen diagonals.
  const RAYS = [
    { dirs: [[-1, 0], [1, 0], [0, -1], [0, 1]], types: ['r', 'q'] },
    { dirs: [[-1, -1], [-1, 1], [1, -1], [1, 1]], types: ['b', 'q'] },
  ];
  for (const { dirs, types } of RAYS) {
    for (const [dr, df] of dirs) {
      let r = rank + dr, f = file + df;
      while (r >= 0 && r < 8 && f >= 0 && f < 8) {
        const p = board[r * 8 + f];
        if (p) {
          if (p.color === byColor && types.includes(p.type)) return true;
          break; // any piece blocks the ray
        }
        r += dr;
        f += df;
      }
    }
  }
  return false;
}

export function isInCheck(gameState, color = gameState.turn) {
  const kingIndex = findKing(gameState.board, color);
  if (kingIndex < 0) return false;
  return isSquareAttackedBy(gameState.board, kingIndex, color === 'w' ? 'b' : 'w');
}

/**
 * Copy a state deeply enough to try a move without touching the original
 * (cheap "what if" simulation — the core of legality checking).
 */
export function cloneState(gameState) {
  return {
    board: gameState.board.map(p => p ? { ...p } : null),
    turn: gameState.turn,
    castling: gameState.castling,
    epSquare: gameState.epSquare,
    halfmove: gameState.halfmove,
    fullmove: gameState.fullmove,
  };
}

/** Apply a move to a state object, mutating it. Used by both game.js and the trainer. */
export function applyMoveToState(gameState, move) {
  const board = gameState.board;

  board[move.from] = null;
  board[move.to] = {
    type: move.promotion || move.piece,
    color: move.color,
  };

  // En passant removes the captured pawn from its actual square.
  if (move.flags?.enPassant && move.capturedIndex != null) {
    board[move.capturedIndex] = null;
  }

  // Castling also moves the rook.
  if (move.flags?.castleK) {
    if (move.color === 'w') { board[63] = null; board[61] = { type: 'r', color: 'w' }; }
    else { board[7] = null; board[5] = { type: 'r', color: 'b' }; }
  }
  if (move.flags?.castleQ) {
    if (move.color === 'w') { board[56] = null; board[59] = { type: 'r', color: 'w' }; }
    else { board[0] = null; board[3] = { type: 'r', color: 'b' }; }
  }

  // Castling rights disappear when the king or a corner rook moves/captures.
  let castling = gameState.castling || '-';
  const drop = flags => { castling = castling.replace(flags, ''); };
  if (move.piece === 'k') drop(move.color === 'w' ? 'KQ' : 'kq');
  for (const [sq, flag] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) {
    if (move.from === sq || move.to === sq) drop(flag);
  }
  if (castling === '') castling = '-';
  gameState.castling = castling;

  // En-passant target square exists only immediately after a double pawn push.
  gameState.epSquare = move.flags?.doublePawn
    ? indexToSquare((move.from + move.to) / 2)
    : null;

  // Clocks.
  gameState.halfmove = (move.piece === 'p' || move.captured) ? 0 : (gameState.halfmove || 0) + 1;
  if (move.color === 'b') gameState.fullmove = (gameState.fullmove || 1) + 1;
  gameState.turn = move.color === 'w' ? 'b' : 'w';

  return gameState;
}

/**
 * All fully legal moves for the side to move: pseudo-legal moves filtered by
 * playing each one and rejecting those that leave own king in check.
 */
export function getLegalMoves(gameState) {
  const pos = toPos(gameState);
  const pseudo = generateMoves(pos);
  return pseudo.filter(move => {
    const test = cloneState(gameState);
    applyMoveToState(test, move);
    return !isInCheck(test, move.color);
  });
}

/** True when `move` is inside the legal move list. */
export function isMoveLegal(gameState, move) {
  return getLegalMoves(gameState).some(m =>
    m.from === move.from && m.to === move.to &&
    (m.promotion || 'q') === (move.promotion || 'q')
  );
}

/**
 * FIDE dead-position approximation used for automatic draws.
 * Handles: K vs K, K+minor vs K, and K+B vs K+B with bishops on the same
 * square colour (no possible mate). Two knights vs king is NOT declared a
 * draw: a mate position exists even though it cannot be forced.
 */
export function isInsufficientMaterial(board) {
  const pieces = board.filter(Boolean);
  const nonKings = pieces.filter(p => p.type !== 'k');
  if (nonKings.length === 0) return true;
  if (nonKings.some(p => p.type === 'p' || p.type === 'r' || p.type === 'q')) return false;

  const minors = nonKings.filter(p => p.type === 'b' || p.type === 'n');
  if (minors.length === 1) return true;
  if (minors.every(p => p.type === 'b')) {
    const colours = new Set();
    for (let i = 0; i < 64; i++) {
      const p = board[i];
      if (p && p.type === 'b') {
        colours.add((Math.floor(i / 8) + (i % 8)) % 2);
      }
    }
    if (colours.size === 1) return true;
  }
  return false;
}

/**
 * Full game status.
 *   checkmate / stalemate / fiftyMove / threefold / insufficientMaterial / playing
 *
 * `legalMoves` can be supplied by the caller to avoid generating the list twice
 * (the game controller and the search both already have it).
 */
export function getGameStatus(gameState, positionHistory = [], legalMoves = null) {
  const moves = legalMoves || getLegalMoves(gameState);
  const inCheck = isInCheck(gameState);

  if (moves.length === 0) {
    return inCheck
      ? { over: true, result: 'checkmate', winner: gameState.turn === 'w' ? 'b' : 'w', inCheck, moves }
      : { over: true, result: 'stalemate', winner: null, inCheck, moves };
  }

  if (gameState.halfmove >= 100) {
    return { over: true, result: 'fiftyMove', winner: null, inCheck, moves };
  }

  // Threefold repetition: same placement (board+turn+castling+ep) 3+ times.
  const pos = toPos(gameState);
  const key = toFen(pos).split(' ').slice(0, 4).join(' ');
  const repeats = positionHistory.filter(k => k === key).length;
  if (repeats >= 3) {
    return { over: true, result: 'threefold', winner: null, inCheck, moves };
  }

  if (isInsufficientMaterial(gameState.board)) {
    return { over: true, result: 'insufficientMaterial', winner: null, inCheck, moves };
  }

  return { over: false, result: 'playing', winner: null, inCheck, moves };
}

/** Position identity used for threefold-repetition detection. */
export function positionKey(gameState) {
  return `${gameState.turn}|${gameState.castling || '-'}|${gameState.epSquare || '-'}|` +
    gameState.board.map(p => p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '.').join('');
}

/** Material balance (positive = white ahead), used for rewards and stats. */
export function materialBalance(board) {
  let balance = 0;
  for (const p of board) {
    if (p && p.type !== 'k') balance += (p.color === 'w' ? 1 : -1) * PIECE_VALUES[p.type];
  }
  return balance;
}

export { toFen, parseFen };
