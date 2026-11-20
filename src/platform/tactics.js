/**
 * tactics.js — Tactical puzzle bank + selection logic.
 *
 * Every puzzle is authored for this project, has an explicit licence, and is
 * validated by test/platform.test.mjs: FEN valid, full solution line legal,
 * mate claims truly mate. No scraped or unlicensed problem sets.
 *
 * `solution` is a full UCI line starting with the solver's move. Odd indices
 * are forced opponent replies used by the trainer to continue the position.
 */

export const PUZZLE_LICENSE = 'CC BY-SA 4.0';
export const PUZZLE_SOURCE = 'Chess AI Lab original position';

export const PUZZLES = [
  {
    id: 'tac-backrank-1',
    title: 'Back-rank mate',
    theme: 'mate',
    themeLabel: 'Back-rank mate',
    rating: 750,
    fen: '6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1',
    solution: ['d1d8'],
    mateIn: 1,
    hints: [
      'The black king is trapped behind its own pawns.',
      'Which white piece can reach the eighth rank in one move?',
      'Play Rd8#.',
    ],
    explanation: 'Rd8# uses the back rank: the king cannot escape to f8 or h8 because the rook controls the whole rank, and its own pawns block f7, g7 and h7.',
  },
  {
    id: 'tac-backrank-2',
    title: 'Back-rank mate with a rook',
    theme: 'mate',
    themeLabel: 'Back-rank mate',
    rating: 800,
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solution: ['d1d8'],
    mateIn: 1,
    hints: [
      'The black king has no luft (escape square) on the back rank.',
      'Use the open d-file.',
      'Rd8#.',
    ],
    explanation: 'Rd8# is mate: the rook attacks g8 along the eighth rank, while f7–g7–h7 block every flight square. The white king on g1 is safe.',
  },
  {
    id: 'tac-queen-mate',
    title: 'Queen on the back rank',
    theme: 'mate',
    themeLabel: 'Back-rank mate',
    rating: 850,
    fen: '6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1',
    solution: ['d1d8'],
    mateIn: 1,
    hints: [
      'A queen can deliver the same back-rank mate as a rook.',
      'The d-file is open.',
      'Qd8#.',
    ],
    explanation: 'Qd8# controls f8, h8 and the whole eighth rank. The black pawns on f7, g7 and h7 prevent the king from stepping forward.',
  },
  {
    id: 'tac-corner-mate',
    title: 'Corner mate',
    theme: 'mate',
    themeLabel: 'Back-rank mate',
    rating: 800,
    fen: '7k/6pp/8/8/8/8/8/R5K1 w - - 0 1',
    solution: ['a1a8'],
    mateIn: 1,
    hints: [
      'The king is on the edge of the board.',
      'Bring the rook to the eighth rank.',
      'Ra8#.',
    ],
    explanation: 'Ra8# gives check along the eighth rank. The king cannot go to h7 or g7 because its own pawns occupy those squares, and g8 is covered by the rook.',
  },
  {
    id: 'tac-knight-fork',
    title: 'Knight fork',
    theme: 'fork',
    themeLabel: 'Knight fork',
    rating: 1000,
    fen: 'r3k3/8/8/1N6/8/8/8/6K1 w - - 0 1',
    solution: ['b5c7'],
    mateIn: null,
    hints: [
      'Look for a square from which the knight attacks two valuable targets at once.',
      'The black king and rook are both vulnerable.',
      'Nc7+ forks the king and the rook.',
    ],
    explanation: 'Nc7+ attacks the king on e8 and the rook on a8 simultaneously. After the king moves, the knight captures the rook. This is a classic knight fork.',
  },
  {
    id: 'tac-queen-fork',
    title: 'Queen fork on two files',
    theme: 'fork',
    themeLabel: 'Queen fork',
    rating: 1050,
    fen: 'r3k3/8/8/8/8/8/8/4K2Q w - - 0 1',
    solution: ['h1e4'],
    mateIn: null,
    hints: [
      'The queen is the best forking piece when lines cross.',
      'Find a square that checks the king and attacks the rook.',
      'Qe4+ hits e8 along the file and a8 along the diagonal.',
    ],
    explanation: 'Qe4+ gives check along the e-file and attacks the rook on a8 along the a8–e4 diagonal. Black must answer the check, and the queen takes the rook next.',
  },
  {
    id: 'tac-skewer',
    title: 'Skewer the queen',
    theme: 'skewer',
    themeLabel: 'Skewer',
    rating: 1000,
    fen: 'k7/8/8/8/q7/8/8/R3K3 w - - 0 1',
    solution: ['a1a4'],
    mateIn: null,
    hints: [
      'A skewer attacks a valuable piece and wins the piece behind it.',
      'The black king and queen share the a-file.',
      'Rxa4+ wins the queen.',
    ],
    explanation: 'Rxa4+ captures the queen and gives check along the a-file to the king on a8. A skewer is the reverse of a pin: the valuable piece is in front.',
  },
  {
    id: 'tac-discovered-double-check',
    title: 'Discovered double check',
    theme: 'discovered',
    themeLabel: 'Discovered attack',
    rating: 1100,
    fen: '8/6k1/8/8/3N4/8/1B6/4K3 w - - 0 1',
    solution: ['d4e6'],
    mateIn: null,
    hints: [
      'One piece is blocking the bishop’s diagonal.',
      'Move it with a check of its own.',
      'Ne6+ discovers the bishop and gives double check.',
    ],
    explanation: 'The knight on d4 blocks the b2–g7 diagonal. Ne6+ moves the knight (which itself checks g7) and discovers the bishop’s check. Double check cannot be blocked or captured — the king must move.',
  },
  {
    id: 'tac-promotion-mate',
    title: 'Promote with check',
    theme: 'promotion',
    themeLabel: 'Promotion',
    rating: 900,
    fen: 'k7/5KP1/8/8/8/8/8/8 w - - 0 1',
    solution: ['g7g8q'],
    mateIn: null,
    hints: [
      'The pawn is one step from promotion.',
      'Choose the strongest promotion piece.',
      'g8=Q+ promotes with check along the eighth rank.',
    ],
    explanation: 'g8=Q+ promotes the pawn and gives check to the king on a8 along the eighth rank. The new queen is immediately active; the white king also protects g8.',
  },
  {
    id: 'tac-pin-win',
    title: 'Exploit the pin',
    theme: 'pin',
    themeLabel: 'Pin',
    rating: 1150,
    fen: '4k3/4n3/8/8/1B6/8/8/4R1K1 w - - 0 1',
    solution: ['e1e7'],
    mateIn: null,
    hints: [
      'The knight on e7 is pinned to the king.',
      'A pinned piece is a poor defender — and a free target.',
      'Rxe7+ wins the knight because the bishop protects e7.',
    ],
    explanation: 'The knight on e7 is pinned along the e-file by the rook. Rxe7+ captures it with check. The king cannot recapture because the bishop on b4 defends e7, so the knight is simply lost.',
  },
  {
    id: 'tac-double-attack',
    title: 'Double attack on the back rank',
    theme: 'fork',
    themeLabel: 'Double attack',
    rating: 1050,
    fen: 'r5k1/8/8/8/3Q4/8/8/6K1 w - - 0 1',
    solution: ['d4d8'],
    mateIn: null,
    hints: [
      'The rook and king are on the same rank.',
      'A check can also attack a piece.',
      'Qd8+ hits the king and the rook.',
    ],
    explanation: 'Qd8+ checks the king on g8 along the eighth rank and simultaneously attacks the rook on a8. Black must deal with the check, and the queen captures the rook next.',
  },
  {
    id: 'tac-en-passant',
    title: 'En passant capture',
    theme: 'special',
    themeLabel: 'Special rules',
    rating: 700,
    fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2',
    solution: ['e5d6'],
    mateIn: null,
    hints: [
      'The black pawn just advanced two squares.',
      'A pawn captures diagonally — including a pawn that passed by.',
      'exd6 e.p.',
    ],
    explanation: 'The black pawn moved from d7 to d5 and stopped beside the white pawn. White may capture it as if it had moved only one square: exd6 en passant.',
  },
];

export const THEMES = [
  { id: 'all', label: 'All themes' },
  ...[...new Set(PUZZLES.map(p => p.theme))].map(id => ({
    id,
    label: PUZZLES.find(p => p.theme === id).themeLabel,
  })),
];

export function getPuzzle(id) {
  return PUZZLES.find(p => p.id === id) || null;
}

/** Deterministic daily puzzle: same puzzle for everyone on the same date. */
export function dailyPuzzle(dateKey) {
  let hash = 0;
  for (const ch of String(dateKey)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PUZZLES[hash % PUZZLES.length];
}

export class TacticsTrainer {
  constructor(profileStore) {
    this.profile = profileStore;
  }

  /**
   * Choose the next puzzle. Priority:
   *   1. failed puzzles (spaced review) when available
   *   2. unsolved puzzles near the learner's rating
   *   3. any puzzle, weighted by proximity
   */
  nextPuzzle({ theme = 'all', reviewFailed = false } = {}) {
    const state = this.profile.state;
    const failedIds = new Set(Object.keys(state.tactics.failed));
    const solvedIds = new Set(Object.keys(state.tactics.solvedIds));
    let pool = PUZZLES.filter(p => theme === 'all' || p.theme === theme);

    if (reviewFailed) {
      const failed = pool.filter(p => failedIds.has(p.id));
      if (failed.length) return this._closest(failed, state.tactics.rating);
    }
    const unsolved = pool.filter(p => !solvedIds.has(p.id) && !failedIds.has(p.id));
    if (unsolved.length) return this._closest(unsolved, state.tactics.rating);
    const failed = pool.filter(p => failedIds.has(p.id));
    if (failed.length) return this._closest(failed, state.tactics.rating);
    return this._closest(pool, state.tactics.rating);
  }

  _closest(pool, rating) {
    if (!pool.length) return null;
    return pool
      .slice()
      .sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating))[0];
  }

  /** Compare one ply of the solution. */
  checkPly(puzzle, uci, ply = 0) {
    const expected = puzzle.solution[ply];
    if (!expected) return false;
    return String(uci).toLowerCase() === expected.toLowerCase();
  }

  /** The opponent reply after the solver's successful move, if any. */
  opponentReply(puzzle, ply) {
    return puzzle.solution[ply + 1] || null;
  }

  isFinalPly(puzzle, ply) {
    return ply + 1 >= puzzle.solution.length;
  }

  submitResult(puzzle, { solved, timeMs, hintsUsed }) {
    return this.profile.recordTactic(puzzle, { solved, timeMs, hintsUsed });
  }

  failedPuzzleCount() {
    return Object.keys(this.profile.state.tactics.failed).length;
  }
}
