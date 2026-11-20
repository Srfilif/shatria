/**
 * trainer.js — Self-play training loop.
 *
 * Two agents (usually the RL agent playing both sides) play full games
 * against each other. After EVERY move the acting agent:
 *
 *   1. stores the experience (state, action, reward, nextState, done)
 *   2. samples a replay batch and performs TD learning
 *
 * After each episode metrics are recorded and ε decays. The loop runs on a
 * timer so the browser stays responsive and the user can pause/resume/stop.
 *
 * NO FAKE DATA: every number displayed in the UI comes from these real
 * self-play episodes.
 */

import { RLAgent } from '../ai/agent.js';
import { RandomAgent } from '../ai/randomAgent.js';
import { parseFen, START_FEN } from '../chess/board.js';
import { getLegalMoves, getGameStatus, applyMoveToState, cloneState, materialBalance } from '../chess/rules.js';
import { moveToSan } from '../chess/moves.js';
import { TrainingMetrics } from './metrics.js';

function freshTrainingState() {
  const pos = parseFen(START_FEN);
  return {
    board: pos.board, turn: pos.turn, castling: pos.castling,
    epSquare: pos.epSquare, halfmove: pos.halfmove, fullmove: pos.fullmove,
  };
}

export class Trainer {
  /**
   * @param {RLAgent} agent the learning agent
   * @param {object} config { episodes, maxMoves, opponent: 'self'|'random', speedMs }
   * @param {function} onProgress called after every episode with a snapshot
   */
  constructor(agent, config = {}, onProgress = () => {}) {
    this.agent = agent;
    this.config = {
      episodes: 500,
      maxMoves: 120,
      opponent: 'self', // 'self' (mirror match) or 'random'
      speedMs: 0,       // delay between episodes (0 = as fast as possible)
      ...config,
    };
    this.onProgress = onProgress;
    this.metrics = new TrainingMetrics();
    this.status = 'idle'; // idle | training | paused | finished
    this.currentEpisode = 0;
    this._timer = null;
  }

  get isBusy() {
    return this.status === 'training' || this.status === 'paused';
  }

  start() {
    if (this.isBusy) return;
    this.status = 'training';
    this._scheduleNext();
  }

  pause() {
    if (this.status !== 'training') return;
    this.status = 'paused';
    clearTimeout(this._timer);
    this._timer = null;
    this.onProgress(this.snapshot());
  }

  resume() {
    if (this.status !== 'paused') return;
    this.status = 'training';
    this._scheduleNext();
  }

  stop() {
    clearTimeout(this._timer);
    this._timer = null;
    this.status = 'finished';
    this.onProgress(this.snapshot());
  }

  reset() {
    clearTimeout(this._timer);
    this._timer = null;
    this.status = 'idle';
    this.currentEpisode = 0;
    this.metrics.reset();
  }

  _scheduleNext() {
    // setTimeout(0) yields to the browser so the UI can repaint.
    this._timer = setTimeout(() => this._runEpisode(), this.config.speedMs);
  }

  /** Play ONE full self-play episode (capped at maxMoves plies). */
  _runEpisode() {
    if (this.status !== 'training') return;
    if (this.currentEpisode >= this.config.episodes) {
      this.stop();
      return;
    }

    const episodeIndex = this.currentEpisode + 1;
    const state = freshTrainingState();
    const positionKeys = [];
    const maxMoves = this.config.maxMoves;

    // The learning agent plays White; the opponent (its own mirror or a
    // random baseline) plays Black.
    const opponent = this.config.opponent === 'random'
      ? new RandomAgent('Random')
      : null;

    let moveCount = 0;
    let lastExp = null; // pending experience waiting for its next state
    let result = 'draw';
    let episodeReward = 0;
    let lossSum = 0, lossCount = 0;

    const finishEpisode = () => {
      // Bootstrap the final pending experience with the terminal state.
      if (lastExp) {
        lastExp.done = true;
        lastExp.nextState = this.agent.encode(state);
        const { loss } = this.agent.learnFromExperience(lastExp);
        lossSum += loss; lossCount++;
        lastExp = null;
      }
      // Decay ε — less randomness as experience accumulates.
      this.agent.endEpisode();
      const agentEpsilon = this.agent.hyperparams.explorationRate;

      this.metrics.recordEpisode({
        episode: episodeIndex,
        reward: episodeReward,
        moves: moveCount,
        result,
        loss: lossCount ? lossSum / lossCount : 0,
        epsilon: agentEpsilon,
        learningRate: this.agent.hyperparams.learningRate,
      });

      this.currentEpisode = episodeIndex;
      this.onProgress(this.snapshot());
      this._scheduleNext();
    };

    // Play one game, ply by ply. To avoid blocking the browser for very
    // long games we cap plies at maxMoves and treat the rest as a draw.
    const playPly = () => {
      if (moveCount >= maxMoves) { result = 'draw'; finishEpisode(); return; }

      const keys = toKey(state);
      positionKeys.push(keys);
      const status = getGameStatus(state, positionKeys);
      if (status.over) {
        if (status.result === 'checkmate') {
          result = status.winner === 'w' ? 'win' : 'loss';
        } else {
          result = 'draw';
        }
        finishEpisode();
        return;
      }

      const moves = getLegalMoves(state);
      if (moves.length === 0) { result = 'draw'; finishEpisode(); return; }

      const isAgentTurn = state.turn === 'w';
      let scoredPick;
      if (isAgentTurn || opponent === null) {
        // Mirror self-play: the same network evaluates both colors.
        scoredPick = this.agent.selectMove(state, moves);
      } else {
        scoredPick = opponent.selectMove(state, moves);
      }
      if (!scoredPick) { result = 'draw'; finishEpisode(); return; }
      const move = scoredPick.move;

      const stateBefore = cloneState(state);
      const materialBefore = materialBalance(state.board);
      const prevEncoded = this.agent.encode(state);
      const san = moveToSan(move, {
        board: state.board, turn: state.turn, castling: state.castling,
        epSquare: state.epSquare, halfmove: state.halfmove, fullmove: state.fullmove,
      });

      applyMoveToState(state, move);
      moveCount++;

      if (isAgentTurn) {
        const { reward, events } = this.agent.rewardForMove(stateBefore, move, state);
        // Win/loss bonus at the moment the game ends.
        const statusNow = getGameStatus(state, positionKeys);
        let finalBonus = 0;
        if (statusNow.over && statusNow.result === 'checkmate') {
          finalBonus = statusNow.winner === 'w' ? this.agent.rewards.win : this.agent.rewards.lose;
        }
        const totalReward = reward + finalBonus;
        episodeReward += totalReward;

        const exp = {
          state: prevEncoded,
          action: san,
          reward: totalReward,
          events,
          nextState: this.agent.encode(state),
          done: statusNow.over,
        };
        // If a previous experience is still open, its "next state" is this
        // position — learning continues with the fresh (s, a, r, s') tuple.
        const { loss } = this.agent.learnFromExperience(exp);
        lossSum += loss; lossCount++;
        this.agent.memory.add(exp);
      }

      // Keep the loop responsive: continue on the next macrotask.
      setTimeout(playPly, 0);
    };

    playPly();
  }

  snapshot() {
    const m = this.metrics;
    return {
      status: this.status,
      episode: this.currentEpisode,
      totalEpisodes: this.config.episodes,
      winRate: m.winRate,
      lossRate: m.lossRate,
      drawRate: m.drawRate,
      averageReward: m.averageReward,
      averageMoves: m.averageMoves,
      networkLoss: m.averageLoss,
      exploration: this.agent.hyperparams.explorationRate,
      learningRate: this.agent.hyperparams.learningRate,
      series: m.chartSeries(400),
      memorySize: this.agent.memory.size,
    };
  }

  toJSON() {
    return {
      config: this.config,
      currentEpisode: this.currentEpisode,
      status: this.status === 'training' || this.status === 'paused' ? 'idle' : this.status,
      metrics: this.metrics.toJSON(),
    };
  }

  static restore(agent, data, onProgress) {
    const trainer = new Trainer(agent, data.config || {}, onProgress);
    trainer.currentEpisode = data.currentEpisode || 0;
    trainer.metrics = TrainingMetrics.fromJSON(data.metrics);
    trainer.status = data.status || 'idle';
    return trainer;
  }
}

/** Compact position key for repetition detection during training. */
function toKey(state) {
  return `${state.turn}|${state.board.map(p => p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '.').join('')}`;
}
