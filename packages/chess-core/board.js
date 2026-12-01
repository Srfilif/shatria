/**
 * board.js — Board representation + numeric encoding.
 *
 * The board is an array of 64 entries. Index 0 = a8 (top-left from White's
 * view), index 63 = h1. Each entry is either null (empty) or
 * { type: 'p'|'n'|'b'|'r'|'q'|'k', color: 'w'|'b' }.
 *
 * Encoding the board as numbers (instead of pictures) is the first step of
 * any chess AI: a neural network can only do math on numbers.
 */

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

/** Piece values used by heuristics and the reward system (centipawn-ish). */
export const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/**
 * Starting position in FEN notation.
 * FEN (Forsyth–Edwards Notation) is the standard text format for describing
 * a chess position: piece placement, active color, castling rights,
 * en-passant target, halfmove clock, fullmove number.
 */
export const START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Convert a 0..63 board index to algebraic square name, e.g. 12 -> 'e8'. */
export function indexToSquare(index) {
  return FILES[index % 8] + RANKS[Math.floor(index / 8)];
}

/** Convert an algebraic square name, e.g. 'e8', to a 0..63 index. */
export function squareToIndex(square) {
  const file = FILES.indexOf(square[0]);
  const rank = RANKS.indexOf(square[1]);
  if (file < 0 || rank < 0) return -1;
  return rank * 8 + file;
}

/** Human-readable description of what each input feature means. */
export const FEATURE_LABELS = [
  'Piece value sum (white − black)',
  'Center control (own pieces in d/e4-5)',
  'Mobility (legal move count)',
  'King safety (own pawn shield)',
  'Pieces under attack',
  'Current turn (1 = white)',
  'Check flag',
  'Castling rights (4 bits)',
  'En passant possible',
];

/**
 * Parse a FEN string into { board, turn, castling, epSquare, halfmove, fullmove }.
 */
export function parseFen(fen) {
  const parts = fen.trim().split(/\s+/);
  const board = new Array(64).fill(null);
  let index = 0;
  for (const ch of parts[0]) {
    if (ch === '/') continue;
    if (/\d/.test(ch)) {
      index += Number(ch);
    } else {
      const color = ch === ch.toUpperCase() ? 'w' : 'b';
      board[index] = { type: ch.toLowerCase(), color };
      index++;
    }
  }
  return {
    board,
    turn: parts[1] || 'w',
    castling: parts[2] || '-',
    epSquare: (!parts[3] || parts[3] === '-') ? null : parts[3],
    halfmove: Number(parts[4] || 0),
    fullmove: Number(parts[5] || 1),
  };
}

/** Serialize a parsed position back to FEN (round-trips with parseFen). */
export function toFen(pos) {
  let placement = '';
  for (let rank = 0; rank < 8; rank++) {
    let empty = 0;
    for (let file = 0; file < 8; file++) {
      const piece = pos.board[rank * 8 + file];
      if (!piece) { empty++; continue; }
      if (empty) { placement += empty; empty = 0; }
      const ch = piece.type;
      placement += piece.color === 'w' ? ch.toUpperCase() : ch;
    }
    if (empty) placement += empty;
    if (rank < 7) placement += '/';
  }
  return [
    placement,
    pos.turn,
    pos.castling || '-',
    pos.epSquare || '-',
    pos.halfmove || 0,
    pos.fullmove || 1,
  ].join(' ');
}

/**
 * Positional feature vector — one compact way to describe a position.
 * Returns an object with a value (for the heuristic agent) and an array
 * (for the neural network input layer).
 */
export function positionFeatures(pos) {
  let material = 0;          // signed: positive favors white
  let centerOwn = 0;         // own pieces in the central 2x2
  let kingShield = 0;        // own pawns adjacent to own king
  let attacked = 0;          // own pieces that could be captured next move

  const ownColor = pos.turn;
  const centerIdx = new Set([27, 28, 35, 36]); // d5, e5, d4, e4

  for (let i = 0; i < 64; i++) {
    const piece = pos.board[i];
    if (!piece) continue;
    const sign = piece.color === 'w' ? 1 : -1;
    material += sign * PIECE_VALUES[piece.type];
    if (piece.color === ownColor) {
      if (centerIdx.has(i)) centerOwn++;
      // Pawn shield: own pawns on the rank directly in front of the king.
      if (piece.type === 'k') {
        const dir = piece.color === 'w' ? -8 : 8;
        for (const d of [dir - 1, dir, dir + 1]) {
          const j = i + d;
          if (j >= 0 && j < 64) {
            const guard = pos.board[j];
            if (guard && guard.type === 'p' && guard.color === piece.color) kingShield++;
          }
        }
      }
    }
  }

  return {
    material,
    centerOwn,
    kingShield,
    attacked,
    turn: pos.turn === 'w' ? 1 : 0,
    castling: ['K', 'Q', 'k', 'q'].map(f => (pos.castling || '').includes(f) ? 1 : 0),
    ep: pos.epSquare ? 1 : 0,
  };
}

/**
 * FEATURE_DIM-dimensional input vector for the neural network.
 * Every number is normalized to roughly [-1, 1] so training stays stable.
 * Note: `turn` is +1 for the side the network is advising (always the
 * mover), so the same network works for both colors.
 */
export const FEATURE_DIM = 10;

export function featuresToVector(pos, mobilityCount = 0) {
  const f = positionFeatures(pos);
  return [
    Math.max(-1, Math.min(1, f.material / 20)),   // material balance
    Math.min(1, f.centerOwn / 4),                 // center control
    Math.min(1, mobilityCount / 40),              // mobility
    Math.min(1, f.kingShield / 3),                // king safety
    Math.min(1, f.attacked / 8),                  // hanging pieces
    1,                                            // bias-like constant term
    f.turn,                                       // 1 = white to move
    f.castling.reduce((a, b) => a + b, 0) / 4,    // castling rights
    f.ep,                                         // en passant available
    Math.min(1, pos.halfmove / 100),              // 50-move-rule progress
  ];
}

/** Alternate encodings offered in the "Board → Input" visualizer. */
export function encodeOneHot(pos) {
  // 64 squares x 13 channels: 6 white pieces, 6 black pieces, empty.
  const types = ['p', 'n', 'b', 'r', 'q', 'k'];
  return pos.board.map(piece => {
    const vec = new Array(13).fill(0);
    if (piece) {
      vec[types.indexOf(piece.type) + (piece.color === 'w' ? 0 : 6)] = 1;
    } else {
      vec[12] = 1;
    }
    return vec;
  });
}

export function encodePieceValues(pos) {
  return pos.board.map(piece =>
    piece ? (piece.color === 'w' ? 1 : -1) * PIECE_VALUES[piece.type] : 0
  );
}
