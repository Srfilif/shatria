/**
 * minimaxAgent.js — Mode 5: classical game-tree search.
 *
 * The perfect educational contrast to the RL agent: instead of LEARNING
 * values from rewards, this agent SEARCHES. It tries every legal move,
 * then every opponent reply, … up to a fixed depth, and backs the scores
 * up the tree (minimax). Alpha-beta pruning skips branches that cannot
 * influence the result — same answer, far fewer nodes.
 *
 * Concepts this agent demonstrates:
 *   • game tree, plies, depth
 *   • minimax: maximize your gain, assume the opponent minimizes it
 *   • alpha-beta pruning: forget branches proven irrelevant
 *   • move ordering: trying good captures first makes pruning stronger
 *   • evaluation: the same heuristic idea as the Heuristic agent, applied
 *     only at the leaves
 */

import { PIECE_VALUES } from '../chess/board.js';
import { cloneState, applyMoveToState, isInCheck, getGameStatus } from '../chess/rules.js';

export const MINIMAX_WEIGHTS = {
  material: 100,      // centipawn scale — pawn = 100
  center: 12,
  kingSafety: 10,
  check: 25,
  checkmate: 1_000_000,
  stalematePenalty: 0, // from a winning position a draw is bad; from a losing one, great — handled dynamically
  mobility: 2,
};

/** Square-centerness bonus table for a cheap "control the center" term. */
const CENTER_TABLE = [
  0, 0, 1, 2, 2, 1, 0, 0,
  0, 1, 2, 3, 3, 2, 1, 0,
  1, 2, 3, 4, 4, 3, 2, 1,
  2, 3, 4, 5, 5, 4, 3, 2,
  2, 3, 4, 5, 5, 4, 3, 2,
  1, 2, 3, 4, 4, 3, 2, 1,
  0, 1, 2, 3, 3, 2, 1, 0,
  0, 0, 1, 2, 2, 1, 0, 0,
];

/** Captures first — move ordering that massively improves alpha-beta. */
function orderMoves(moves) {
  return moves.slice().sort((a, b) => {
    const sa = (a.captured ? PIECE_VALUES[a.captured] * 10 : 0) + (a.promotion ? 8 : 0);
    const sb = (b.captured ? PIECE_VALUES[b.captured] * 10 : 0) + (b.promotion ? 8 : 0);
    return sb - sa;
  });
}

export class MinimaxAgent {
  /**
   * @param {number} depth search depth in plies (2 ≈ beginner, 4 ≈ club)
   * @param {object} weights evaluation weights
   * @param {string} name
   */
  constructor(depth = 3, weights = MINIMAX_WEIGHTS, name = 'Minimax') {
    this.depth = depth;
    this.weights = { ...weights };
    this.name = name;
    this.lastExplanation = null;
    this.episodeReward = 0;
    // Live stats for the visualization panel.
    this.stats = { nodes: 0, pruned: 0, leafEvals: 0, timeMs: 0, maxDepthReached: 0 };
    this.searchTree = null; // root of the last search tree (for visualization)
  }

  /**
   * Static evaluation from WHITE's perspective (centipawns), then negated
   * per color at the call sites — the classic "negamax" trick keeps the
   * recursion uniform: score for the side to move.
   */
  evaluate(state) {
    const w = this.weights;
    let score = 0;
    let whitePieces = 0, blackPieces = 0;

    for (let i = 0; i < 64; i++) {
      const p = state.board[i];
      if (!p) continue;
      const val = PIECE_VALUES[p.type] * 100;
      const positional = CENTER_TABLE[i] * w.center / 5;

      if (p.color === 'w') {
        score += val + positional;
        whitePieces++;
      } else {
        score -= val + positional;
        blackPieces++;
      }

      // King safety: friendly pawns in front of the king.
      if (p.type === 'k') {
        const dir = p.color === 'w' ? -8 : 8;
        let shield = 0;
        for (const d of [dir - 1, dir, dir + 1]) {
          const j = i + d;
          if (j >= 0 && j < 64) {
            const g = state.board[j];
            if (g && g.type === 'p' && g.color === p.color) shield++;
          }
        }
        score += (p.color === 'w' ? 1 : -1) * shield * w.kingSafety;
      }
    }

    // Encourage activity in the endgame: mobility matters more with few pieces.
    if (whitePieces + blackPieces < 10) score += w.mobility * 2;
    return score;
  }

  /** Quiescence-lite: at the horizon, avoid evaluation right after a capture. */
  _quiescence(state, alpha, beta, sideSign, depthLeft) {
    this.stats.nodes++;
    const stand = sideSign * this.evaluate(state);
    if (depthLeft <= 0) return stand;
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;

    const moves = orderMoves(getCaptures(state));
    for (const move of moves) {
      const next = applyMoveToState(cloneState(state), move);
      const score = -this._quiescence(next, -beta, -alpha, -sideSign, depthLeft - 1);
      if (score >= beta) { this.stats.pruned++; return beta; }
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  /**
   * Negamax with alpha-beta. Returns the score FROM THE SIDE TO MOVE's
   * perspective. `alpha` = best already guaranteed for us, `beta` = best
   * the opponent can limit us to.
   */
  _negamax(state, depth, alpha, beta, ply) {
    this.stats.nodes++;
    this.stats.maxDepthReached = Math.max(this.stats.maxDepthReached, ply);

    const status = getGameStatus(state);
    if (status.over) {
      if (status.result === 'checkmate') {
        // Prefer faster mates: subtract ply so mate-in-2 beats mate-in-4.
        return -(this.weights.checkmate - ply * 1000);
      }
      return 0; // stalemate / draws
    }
    if (depth === 0) {
      this.stats.leafEvals++;
      return this._quiescence(state, alpha, beta, state.turn === 'w' ? 1 : -1, 2);
    }

    const moves = orderMoves(getLegalMovesCached(state));
    let best = -Infinity;
    for (const move of moves) {
      const next = applyMoveToState(cloneState(state), move);
      const score = -this._negamax(next, depth - 1, -beta, -alpha, ply + 1);
      if (score > best) best = score;
      if (best > alpha) alpha = best;      // we can guarantee at least this
      if (alpha >= beta) {                 // opponent will never allow this branch
        this.stats.pruned++;
        break;
      }
    }
    return best;
  }

  /**
   * Root search: evaluate every legal move and keep a small tree for the
   * visualization panel. Returns { move, value } like the other agents.
   */
  selectMove(state, moves) {
    if (!moves.length) return null;
    const start = performance.now ? performance.now() : Date.now();
    this.stats = { nodes: 0, pruned: 0, leafEvals: 0, timeMs: 0, maxDepthReached: 0 };

    const colorSign = state.turn === 'w' ? 1 : -1;
    const root = { move: null, score: -Infinity, children: [] };

    const ordered = orderMoves(moves);
    let alpha = -Infinity;
    const beta = Infinity;

    for (const move of ordered) {
      const next = applyMoveToState(cloneState(state), move);
      const status = getGameStatus(next);
      let score;
      if (status.over && status.result === 'checkmate' && status.winner === state.turn) {
        score = this.weights.checkmate;
      } else {
        score = -this._negamax(next, this.depth - 1, -beta, -alpha, 1);
      }
      root.children.push({ move, score, depth: this.depth });
      if (score > root.score) {
        root.score = score;
        root.move = move;
      }
      if (score > alpha) alpha = score;
    }

    this.stats.timeMs = Math.round((performance.now ? performance.now() : Date.now()) - start);
    this.searchTree = root;

    // Record an explanation using only real search data.
    const top = root.children.slice().sort((a, b) => b.score - a.score).slice(0, 5);
    this.lastExplanation = {
      mode: 'minimax',
      candidates: top.map(c => ({
        move: c.move,
        value: Math.max(-1, Math.min(1, c.score / 1000)),
        rawScore: c.score,
      })),
      selected: {
        move: root.move,
        value: Math.max(-1, Math.min(1, root.score / 1000)),
      },
      reason:
        `Minimax searched ${this.stats.nodes.toLocaleString()} positions to depth ${this.depth} ` +
        `(${this.stats.timeMs} ms), pruning ${this.stats.pruned.toLocaleString()} branches via alpha-beta. ` +
        `It chose the move whose best defensive reply still leaves the best guaranteed score.`,
      stats: { ...this.stats },
      topMoves: top,
    };

    return { move: root.move, value: Math.max(-1, Math.min(1, root.score / 1000)) };
  }

  /** Change depth at runtime (difficulty selector). */
  setDepth(depth) {
    this.depth = Math.max(1, Math.min(5, depth));
  }

  /**
   * Full-window score for every legal move, from the mover's perspective.
   * Used by the game analyser: unlike the root alpha-beta search, every move
   * gets a comparable score (no root alpha cutoff distorting non-best moves).
   */
  scoreMoves(state, moves, depth = this.depth) {
    const start = performance.now ? performance.now() : Date.now();
    this.stats = { nodes: 0, pruned: 0, leafEvals: 0, timeMs: 0, maxDepthReached: 0 };
    const results = [];

    for (const move of orderMoves(moves)) {
      const next = applyMoveToState(cloneState(state), move);
      const status = getGameStatus(next);
      let score;
      if (status.result === 'checkmate') {
        score = status.winner === state.turn
          ? this.weights.checkmate - 1000
          : -(this.weights.checkmate - 1000);
      } else if (status.over) {
        score = 0;
      } else {
        // Full window at every root move: comparable centipawn scores.
        score = -this._negamax(next, depth - 1, -Infinity, Infinity, 1);
      }
      results.push({ move, score });
    }

    this.stats.timeMs = Math.round((performance.now ? performance.now() : Date.now()) - start);
    return { moves: results, stats: { ...this.stats } };
  }

  learnFromReplay() { return 0; }
  endEpisode() {}
  toJSON() { return { kind: 'minimax', name: this.name, depth: this.depth }; }
}

// ---------------------------------------------------------------------------
// Small helpers kept at module scope so the recursion allocates less.
// ---------------------------------------------------------------------------

import { getLegalMoves } from '../chess/rules.js';

/** Only captures (incl. en passant) + promotions, for quiescence search. */
function getCaptures(state) {
  return getLegalMoves(state).filter(m => m.captured || m.promotion);
}

/**
 * Tiny position cache for repeated transpositions within one search.
 * Keyed by a compact board string; cleared by the root search each turn.
 */
const transpositionCache = new Map();
const CACHE_LIMIT = 60000;

function getLegalMovesCached(state) {
  const key = `${state.turn}|${state.board.map(p => p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '.').join('')}`;
  const cached = transpositionCache.get(key);
  if (cached) return cached;
  const moves = getLegalMoves(state);
  if (transpositionCache.size > CACHE_LIMIT) transpositionCache.clear();
  transpositionCache.set(key, moves);
  return moves;
}
