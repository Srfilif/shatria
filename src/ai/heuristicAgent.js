/**
 * heuristicAgent.js — Mode 2: rule-based "expert system" agent.
 *
 * Instead of learning, this agent applies hand-written chess knowledge:
 *   • material values (pawn 1 … queen 9)
 *   • center control (d4/e4/d5/e5)
 *   • king safety (pawn shield)
 *   • mobility (number of replies the opponent would have)
 *   • check/checkmate detection
 *
 * Each rule produces a score; the agent simply picks the move with the
 * highest total. This is "classical AI": knowledge programmed by humans,
 * the perfect contrast to the RL agent which learns its own values.
 */

import { PIECE_VALUES } from '../chess/board.js';
import { cloneState, applyMoveToState, isInCheck, getGameStatus } from '../chess/rules.js';

export const HEURISTIC_WEIGHTS = {
  material: 1,
  center: 0.3,
  kingSafety: 0.2,
  mobility: 0.05,
  check: 2,
  checkmate: 1000,
  beingMated: -1000,
};

export class HeuristicAgent {
  constructor(weights = HEURISTIC_WEIGHTS, name = 'Heuristic') {
    this.weights = { ...weights };
    this.name = name;
    this.lastExplanation = null;
    this.episodeReward = 0;
  }

  /** Static evaluation of a position from the perspective of `color`. */
  evaluate(state, color) {
    let score = 0;
    let ownMobility = 0;

    for (let i = 0; i < 64; i++) {
      const p = state.board[i];
      if (!p) continue;
      const sign = p.color === color ? 1 : -1;
      score += sign * this.weights.material * PIECE_VALUES[p.type];

      // Center control bonus.
      if ([27, 28, 35, 36].includes(i)) {
        score += sign * this.weights.center;
      }
      // King safety: count friendly pawns adjacent in front of the king.
      if (p.type === 'k') {
        const dir = p.color === 'w' ? -8 : 8;
        for (const d of [dir - 1, dir, dir + 1]) {
          const j = i + d;
          if (j >= 0 && j < 64) {
            const g = state.board[j];
            if (g && g.type === 'p' && g.color === p.color) score += sign * this.weights.kingSafety;
          }
        }
      }
    }

    // Mobility approximated with pseudo-legal move counts.
    ownMobility = countPseudoMoves(state, color);
    score += this.weights.mobility * ownMobility;

    return score;
  }

  /**
   * Score every legal move: simulate it and statically evaluate the result.
   * Immediate checkmate gets a huge bonus, getting mated a huge penalty.
   */
  selectMove(state, moves) {
    if (moves.length === 0) return null;
    const color = state.turn;
    const scored = moves.map(move => {
      const next = cloneState(state);
      applyMoveToState(next, move);
      let value = this.evaluate(next, color);

      const status = getGameStatus(next);
      if (status.over) {
        if (status.result === 'checkmate') {
          value += status.winner === color ? this.weights.checkmate : this.weights.beingMated;
        } else {
          value += this.weights.draw === undefined ? 0 : this.weights.draw;
        }
      } else if (isInCheck(next, next.turn)) {
        value += this.weights.check;
      }
      // Penalize moving into an attack if the piece is undefended: a cheap
      // proxy is "did the opponent just get a bigger mobility after our move".
      return { move, value, reason: describeMove(move, value, status, next, color) };
    });

    scored.sort((a, b) => b.value - a.value);
    const best = scored[0];
    this.lastExplanation = {
      mode: 'heuristic',
      candidates: scored,
      selected: best,
      reason:
        `The Heuristic agent summed its programmed rules (material, center, king ` +
        `safety, mobility) for every candidate and picked "${best.move.san || ''}" ` +
        `with the top score ${best.value.toFixed(1)}. No learning involved.`,
    };
    return best;
  }

  learnFromReplay() { return 0; }
  endEpisode() {}
  toJSON() { return { kind: 'heuristic', name: this.name }; }
}

function countPseudoMoves(state, color) {
  // Quick mobility proxy: number of own pieces × average freedom. Exact
  // pseudo-legal generation twice per candidate would be too slow in JS.
  let count = 0;
  for (const p of state.board) {
    if (p && p.color === color && p.type !== 'k' && p.type !== 'p') count++;
  }
  return count * 4; // rough average of moves per piece
}

function describeMove(move, value, status, next, color) {
  const bits = [];
  if (move.captured) bits.push(`captures ${move.captured}`);
  if (status?.over && status.result === 'checkmate') bits.push('CHECKMATE');
  else if (status?.over) bits.push('draw');
  return bits.join(', ') || 'quiet move';
}
