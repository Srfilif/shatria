/**
 * analyzer.js — Real game analysis with the bundled minimax engine.
 *
 * This is NOT Stockfish. It is the project's alpha-beta search, labelled
 * honestly. It produces per-move centipawn loss, move classifications,
 * accuracy, key moments and a pedagogical summary.
 *
 * For stronger analysis, `StockfishAdapter` (stockfishAdapter.js) can be
 * enabled by dropping the engine files into /vendor. The UI states which
 * engine produced the report.
 */

import { parseFen, toFen } from '../chess/board.js';
import { getLegalMoves, isInCheck } from '../chess/rules.js';
import { parsePgn, moveToSan, moveToUci } from '../chess/notation.js';
import { MinimaxAgent } from '../ai/minimaxAgent.js';
export const ENGINE_NAME = 'Shatria local engine (alpha-beta)';
/** Hard cap on imported PGN size: analysis is a browser-side operation. */
export const PGN_MAX_CHARS = 200_000;

export const CLASSIFICATIONS = {
  forced: { key: 'forced', label: 'Forced', icon: '➡️', color: 'muted', description: 'Only legal move.' },
  precise: { key: 'precise', label: 'Precise', icon: '💎', color: 'blue', description: 'Best move that keeps a strong advantage.' },
  excellent: { key: 'excellent', label: 'Excellent', icon: '⭐', color: 'green', description: 'As good as the best move.' },
  good: { key: 'good', label: 'Good', icon: '✅', color: 'green', description: 'Sound move with a small loss.' },
  inaccuracy: { key: 'inaccuracy', label: 'Inaccuracy', icon: '⚠️', color: 'yellow', description: 'Lets some advantage slip.' },
  mistake: { key: 'mistake', label: 'Mistake', icon: '❌', color: 'orange', description: 'A serious positional or tactical error.' },
  blunder: { key: 'blunder', label: 'Blunder', icon: '💥', color: 'red', description: 'Loses material or the game.' },
};

const MATE_SCORE = 900000;

/** Classify a move from its centipawn loss and the position's best score. */
export function classifyMove(cpLoss, { forced = false, bestScore = 0 } = {}) {
  if (forced) return CLASSIFICATIONS.forced;
  if (cpLoss <= 10) {
    return bestScore >= 200 ? CLASSIFICATIONS.precise : CLASSIFICATIONS.excellent;
  }
  if (cpLoss <= 40) return CLASSIFICATIONS.good;
  if (cpLoss <= 100) return CLASSIFICATIONS.inaccuracy;
  if (cpLoss <= 250) return CLASSIFICATIONS.mistake;
  return CLASSIFICATIONS.blunder;
}

/** Human-readable evaluation: +1.25, -0.40, M3 (mate in 3 for White). */
export function formatEvaluation(cp, { mateFor = null } = {}) {
  if (mateFor) return `M${mateFor}`;
  if (Math.abs(cp) >= MATE_SCORE - 10000) {
    return cp > 0 ? 'M?' : '-M?';
  }
  const pawns = cp / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

/** Convert a search score into a White-perspective evaluation. */
function whiteEval(score, turn) {
  return turn === 'w' ? score : -score;
}

/**
 * Analyse a single position.
 * @returns {{ bestMove, bestSan, bestScore, evalWhite, moves, stats }}
 */
export function analyzePosition(fen, { depth = 2 } = {}) {
  const state = parseFen(fen);
  const legal = getLegalMoves(state);
  if (!legal.length) {
    return {
      bestMove: null, bestSan: null, bestScore: 0, evalWhite: 0, moves: [], stats: null,
    };
  }
  const agent = new MinimaxAgent(depth);
  const result = agent.scoreMoves(state, legal, depth);
  const best = result.moves.reduce((a, b) => (b.score > a.score ? b : a), result.moves[0]);
  return {
    bestMove: best.move,
    bestSan: moveToSan(best.move, state, legal),
    bestScore: best.score,
    evalWhite: whiteEval(best.score, state.turn),
    moves: result.moves,
    stats: result.stats,
  };
}

/**
 * Analyse a PGN game.
 *
 * @param {string} pgn
 * @param {object} options { depth = 2, maxPlies = 300, onProgress }
 */
export async function analyzeGame(pgn, { depth = 2, maxPlies = 300, onProgress = null } = {}) {
  const text = typeof pgn === 'string' ? pgn : String(pgn ?? '');
  if (text.length > PGN_MAX_CHARS) {
    throw new Error(`PGN too large: ${text.length} characters (limit ${PGN_MAX_CHARS})`);
  }
  const safeDepth = Math.max(1, Math.min(4, Number(depth) || 2));
  const parsed = parsePgn(text);
  const entries = parsed.moves.slice(0, maxPlies);
  if (!entries.length) throw new Error('The PGN does not contain any moves');

  const agent = new MinimaxAgent(safeDepth);
  const analyses = [];
  const positionEvals = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const state = parseFen(entry.fenBefore);
    const legal = getLegalMoves(state);
    const scored = agent.scoreMoves(state, legal, safeDepth);
    const best = scored.moves.reduce((a, b) => (b.score > a.score ? b : a), scored.moves[0]);
    const played = scored.moves.find(m => moveToUci(m.move) === entry.uci);
    const playedScore = played ? played.score : -Infinity;
    const cpLoss = played ? Math.max(0, best.score - played.score) : MATE_SCORE;
    const classification = classifyMove(cpLoss, {
      forced: legal.length === 1,
      bestScore: best.score,
    });

    positionEvals[i] = whiteEval(best.score, state.turn);

    const accuracy = classification.key === 'forced'
      ? 100
      : Math.max(0, Math.min(100, 100 * Math.exp(-cpLoss / 220)));

    analyses.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: state.turn,
      san: entry.san,
      uci: entry.uci,
      fenBefore: entry.fenBefore,
      fenAfter: entry.fenAfter,
      bestMove: best.move,
      bestSan: moveToSan(best.move, state, legal),
      bestUci: moveToUci(best.move),
      bestScore: best.score,
      playedScore,
      cpLoss: Math.round(Math.min(cpLoss, 1000)), // tope: una mate no debe inflar el promedio
      classification: classification.key,
      evalBeforeWhite: positionEvals[i],
      evalAfterWhite: null,
      accuracy,
    });

    if (onProgress) {
      onProgress({ stage: 'positions', done: i + 1, total: entries.length, san: entry.san });
    }
    // Yield to the browser so the progress bar can paint.
    await new Promise(resolve => setTimeout(resolve, 0));
  }

  // Final position evaluation (used as evalAfterWhite of the last move).
  const finalState = parseFen(parsed.finalFen);
  if (getLegalMoves(finalState).length === 0) {
    positionEvals[entries.length] = isInCheck(finalState)
      ? (finalState.turn === 'w' ? -MATE_SCORE : MATE_SCORE)
      : 0;
  } else {
    const finalScored = agent.scoreMoves(finalState, getLegalMoves(finalState), safeDepth);
    const finalBest = finalScored.moves.reduce((a, b) => (b.score > a.score ? b : a), finalScored.moves[0]);
    positionEvals[entries.length] = whiteEval(finalBest.score, finalState.turn);
  }
  analyses.forEach((move, index) => {
    move.evalAfterWhite = positionEvals[index + 1];
  });

  return {
    engine: ENGINE_NAME,
    depth: safeDepth,
    headers: parsed.headers,
    result: parsed.result,
    startFen: parsed.startFen,
    finalFen: parsed.finalFen,
    moves: analyses,
    positionEvals,
    summary: buildSummary(analyses, parsed.headers),
  };
}

function buildSummary(moves, headers) {
  const counts = {
    forced: 0, precise: 0, excellent: 0, good: 0,
    inaccuracy: 0, mistake: 0, blunder: 0,
  };
  for (const move of moves) counts[move.classification]++;

  const totalLoss = moves.reduce((sum, m) => sum + m.cpLoss, 0);
  const avgCpLoss = moves.length ? totalLoss / moves.length : 0;
  const accuracy = moves.length
    ? moves.reduce((sum, m) => sum + m.accuracy, 0) / moves.length
    : 0;

  const opening = moves.slice(0, Math.min(12, moves.length));
  const openingAccuracy = opening.length
    ? opening.reduce((sum, m) => sum + m.accuracy, 0) / opening.length
    : 100;

  const keyMoments = moves
    .slice()
    .sort((a, b) => b.cpLoss - a.cpLoss)
    .slice(0, 3)
    .filter(m => m.cpLoss > 40)
    .map(m => ({
      ply: m.ply,
      moveNumber: m.moveNumber,
      color: m.color,
      san: m.san,
      bestSan: m.bestSan,
      cpLoss: m.cpLoss,
      classification: m.classification,
    }));

  const whiteAccuracy = averageAccuracy(moves.filter(m => m.color === 'w'));
  const blackAccuracy = averageAccuracy(moves.filter(m => m.color === 'b'));

  return {
    counts,
    accuracy: round1(accuracy),
    avgCpLoss: Math.round(avgCpLoss),
    openingAccuracy: round1(openingAccuracy),
    whiteAccuracy,
    blackAccuracy,
    totalMoves: moves.length,
    keyMoments,
    recommendations: buildRecommendations(counts, openingAccuracy, moves.length),
    verdict: verdictFor(accuracy, counts),
  };
}

function averageAccuracy(moves) {
  if (!moves.length) return null;
  return round1(moves.reduce((sum, m) => sum + m.accuracy, 0) / moves.length);
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function verdictFor(accuracy, counts) {
  if (accuracy >= 90) return 'Very accurate game. Focus on converting small advantages.';
  if (accuracy >= 80) return 'Solid game with a few improvable moments.';
  if (accuracy >= 65) return 'Reasonable game; tactical mistakes cost you.';
  return 'Many errors. Slow down, check threats, and practise tactics before playing faster.';
}

/**
 * Stable verdict key for the same thresholds as verdictFor().
 * The UI translates the key; the English sentence stays for API consumers.
 */
export function verdictKeyFor(accuracy) {
  if (accuracy >= 90) return 'excellent';
  if (accuracy >= 80) return 'good';
  if (accuracy >= 65) return 'fair';
  return 'poor';
}

function buildRecommendations(counts, openingAccuracy, totalMoves) {
  const recs = [];
  if (counts.blunder > 0) {
    recs.push({
      kind: 'tactics',
      count: counts.blunder,
      title: 'Tactical training',
      reason: `${counts.blunder} blunder${counts.blunder > 1 ? 's' : ''}: practise pins, forks and back-rank mates.`,
      lessonId: 'l4-forks',
      action: 'tactics',
    });
  }
  if (counts.mistake > 0) {
    recs.push({
      kind: 'captures',
      count: counts.mistake,
      title: 'Check every capture and check',
      reason: `${counts.mistake} mistake${counts.mistake > 1 ? 's' : ''}: calculate the opponent's best reply before moving.`,
      lessonId: 'l4-pins',
      action: 'academy',
    });
  }
  if (openingAccuracy < 75) {
    recs.push({
      kind: 'opening',
      count: 0,
      title: 'Opening principles',
      reason: 'Your first moves lose ground. Focus on centre, development and king safety.',
      lessonId: 'l3-development',
      action: 'academy',
    });
  }
  if (counts.inaccuracy >= Math.max(3, Math.round(totalMoves * 0.25)) && counts.blunder === 0) {
    recs.push({
      kind: 'planning',
      count: 0,
      title: 'Positional planning',
      reason: 'Many small inaccuracies: improve your worst piece before starting an attack.',
      lessonId: 'l6-plans',
      action: 'academy',
    });
  }
  if (!recs.length) {
    recs.push({
      kind: 'clean',
      count: 0,
      title: 'Keep the accuracy',
      reason: 'No major errors found. Review the key moments and try a stronger opponent.',
      lessonId: 'l8-calculation',
      action: 'academy',
    });
  }
  return recs.slice(0, 3);
}

/** Aggregate stats for a list of analysed games (used by the profile). */
export function summarizeAnalyses(analyses) {
  if (!analyses.length) return null;
  const accuracy = analyses.reduce((sum, a) => sum + a.summary.accuracy, 0) / analyses.length;
  const blunders = analyses.reduce((sum, a) => sum + a.summary.counts.blunder, 0);
  return { games: analyses.length, accuracy: round1(accuracy), blunders };
}

export { toFen };
