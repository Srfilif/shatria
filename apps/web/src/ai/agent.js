/**
 * agent.js — Reinforcement Learning / Neural Network agent.
 *
 * Implements the core RL loop the whole lab teaches:
 *
 *   STATE → ACTION → REWARD → NEW STATE
 *
 * The agent keeps a small neural network that approximates the *value* of a
 * position V(s) ∈ [-1, 1] (+1 great for the mover, −1 terrible). This is an
 * educatonal, simplified TD-learning setup (no Deep Q-Network): the network
 * learns to predict how good a position is, and candidate moves are ranked
 * by the value of the position they lead to.
 *
 * Learning rule (temporal difference with replay):
 *   target = r + γ · V(s')   (or just r when the episode ends)
 *   The network is trained so V(s) ≈ target on replayed experiences.
 */

import { NeuralNetwork } from './neuralNetwork.js';
import { ReplayMemory } from './replayMemory.js';
import { DEFAULT_REWARDS, captureKey } from './rewardSystem.js';
import { featuresToVector, FEATURE_DIM } from '../chess/board.js';
import {
  cloneState, applyMoveToState, isInCheck, getGameStatus,
} from '../chess/rules.js';

export const DEFAULT_HYPERPARAMS = {
  learningRate: 0.005,
  discountFactor: 0.9,   // γ — how much future rewards matter (0 = greedy now)
  explorationRate: 1.0,  // ε — probability of a random move (1 = pure explorer)
  explorationDecay: 0.995, // ε multiplied by this after every episode
  minExploration: 0.05,
  batchSize: 16,
  architecture: `${FEATURE_DIM}-24-16-1`,
};

export function cloneHyperparams(h = DEFAULT_HYPERPARAMS) {
  return { ...h };
}

export class RLAgent {
  /**
   * @param {object} rewards reward config (see rewardSystem.js)
   * @param {object} hyperparams training hyperparameters
   * @param {NeuralNetwork} [network] existing network to reuse
   */
  constructor(rewards = { ...DEFAULT_REWARDS }, hyperparams = cloneHyperparams(), network = null) {
    this.rewards = { ...rewards };
    this.hyperparams = cloneHyperparams(hyperparams);
    this.network = network || new NeuralNetwork(
      this.hyperparams.architecture.split('-').map(Number)
    );
    this.memory = new ReplayMemory();
    // Per-episode bookkeeping (reset by the trainer between episodes).
    this.episodeReward = 0;
    this.lastExplanation = null;
  }

  /** Current ε as a percentage — used by the Exploration vs Exploitation UI. */
  get explorationPercent() {
    return Math.round(this.hyperparams.explorationRate * 100);
  }

  /** Build the numeric input vector for a position. */
  encode(state) {
    return featuresToVector(state, 0);
  }

  /**
   * Evaluate every legal move: simulate it, encode the resulting position,
   * and ask the network V(s') how good the new state looks *from the
   * mover's perspective*.
   * @returns {{move, value, features}[]} sorted best → worst
   */
  evaluateMoves(state, moves) {
    const color = state.turn;
    const scored = moves.map(move => {
      const next = cloneState(state);
      applyMoveToState(next, move);
      const vector = this.encode(next);
      // If the move gives checkmate, the value is certain — no network needed.
      const status = getGameStatus(next);
      let value;
      if (status.over && status.result === 'checkmate' && status.winner === color) {
        value = 1;
      } else if (status.over && status.result === 'checkmate') {
        value = -1;
      } else {
        // From the opponent's perspective flip the sign: a position that is
        // good for the opponent is bad for us.
        value = -this.network.predict(vector)[0];
      }
      return { move, value, features: vector };
    });
    scored.sort((a, b) => b.value - a.value);
    return scored;
  }

  /**
   * ε-greedy action selection — the heart of Exploration vs Exploitation:
   * with probability ε pick a random move (EXPLORE), otherwise the move the
   * network currently values most (EXPLOIT).
   */
  selectMove(state, moves, explore = true) {
    if (moves.length === 0) return null;
    const scored = this.evaluateMoves(state, moves);

    if (explore && Math.random() < this.hyperparams.explorationRate) {
      const pick = scored[Math.floor(Math.random() * scored.length)];
      this.lastExplanation = {
        mode: 'explore',
        candidates: scored,
        selected: pick,
        reason:
          `ε = ${this.hyperparams.explorationRate.toFixed(2)} → the agent EXPLORED: ` +
          `it picked a random legal move instead of its current best, to gather new experience.`,
      };
      return pick;
    }

    const best = scored[0];
    this.lastExplanation = {
      mode: 'exploit',
      candidates: scored,
      selected: best,
      reason:
        `The agent EXPLOITED its policy: "${best.move.san || ''}" leads to the position ` +
        `with the highest estimated value V ≈ ${best.value.toFixed(2)} among ${scored.length} candidates.`,
    };
    return best;
  }

  /**
   * Compute the immediate reward for a move just played, from `color`'s
   * perspective. Event-based rewards come straight from the config table.
   */
  rewardForMove(stateBefore, move, stateAfter) {
    let r = 0;
    const events = [];

    if (move.captured) {
      const key = captureKey(move.captured);
      if (key) { r += this.rewards[key]; events.push({ key, value: this.rewards[key] }); }
    }
    const afterStatus = getGameStatus(stateAfter);
    if (afterStatus.over && afterStatus.result === 'checkmate') {
      if (afterStatus.winner === move.color) {
        r += this.rewards.checkmate; events.push({ key: 'checkmate', value: this.rewards.checkmate });
      } else {
        r += this.rewards.lose; events.push({ key: 'lose', value: this.rewards.lose });
      }
    } else {
      const oppInCheck = isInCheck(stateAfter, stateAfter.turn);
      if (oppInCheck) { r += this.rewards.check; events.push({ key: 'check', value: this.rewards.check }); }
      // Small penalty when the move visibly worsens our material balance.
      const before = materialDelta(stateBefore, move.color);
      const after = materialDelta(stateAfter, move.color);
      if (after < before - 2) {
        r += this.rewards.badPositionMove;
        events.push({ key: 'badPositionMove', value: this.rewards.badPositionMove });
      }
    }
    return { reward: r, events };
  }

  /**
   * Learn from one experience with the TD rule:
   *   target = r + γ · V(s')
   * The network's prediction for s is nudged towards that target.
   */
  learnFromExperience(exp) {
    const current = this.network.predict(exp.state)[0];
    let target;
    if (exp.done) {
      target = exp.reward;
    } else {
      // Value of the next state from the *mover's* perspective; the next
      // mover is the opponent, so flip the sign.
      const nextValue = -this.network.predict(exp.nextState)[0];
      target = exp.reward + this.hyperparams.discountFactor * nextValue;
    }
    target = Math.max(-1, Math.min(1, target / 100)); // rewards are ±100-scale
    const loss = this.network.trainStep(exp.state, [target], this.hyperparams.learningRate);
    return { loss, current, target };
  }

  /** Sample a replay batch and run one learning pass over it. */
  learnFromReplay() {
    const batch = this.memory.sampleBatch(this.hyperparams.batchSize);
    let lossSum = 0, n = 0;
    for (const exp of batch) {
      const { loss } = this.learnFromExperience(exp);
      lossSum += loss; n++;
    }
    return n ? lossSum / n : 0;
  }

  /** Called by the trainer at the end of every episode. */
  endEpisode() {
    this.hyperparams.explorationRate = Math.max(
      this.hyperparams.minExploration,
      this.hyperparams.explorationRate * this.hyperparams.explorationDecay
    );
  }

  toJSON() {
    return {
      network: this.network.toJSON(),
      memory: this.memory.toJSON(),
      hyperparams: this.hyperparams,
    };
  }

  static fromJSON(data) {
    const agent = new RLAgent(
      { ...DEFAULT_REWARDS },
      { ...DEFAULT_HYPERPARAMS, ...(data.hyperparams || {}) },
      NeuralNetwork.fromJSON(data.network)
    );
    if (data.memory) agent.memory = ReplayMemory.fromJSON(data.memory);
    return agent;
  }
}

/** Signed material count for one color (kings excluded). */
function materialDelta(state, color) {
  const values = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  let sum = 0;
  for (const p of state.board) {
    if (p && p.color === color && p.type !== 'k') sum += values[p.type];
  }
  return sum;
}
