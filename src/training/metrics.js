/**
 * metrics.js — Training statistics accumulator.
 *
 * Everything the dashboards and charts show comes from this object: it is
 * updated by the trainer after every episode, never faked.
 */

import { materialBalance } from '../chess/rules.js';

export class TrainingMetrics {
  constructor() {
    this.reset();
  }

  reset() {
    this.episodes = [];        // one entry per completed episode
    this.wins = 0;
    this.losses = 0;
    this.draws = 0;
    this.totalReward = 0;
    this.totalMoves = 0;
    this.lossHistory = [];     // neural network error per learning step
  }

  /**
   * Record one finished episode.
   * @param {object} e { episode, reward, moves, result, loss, epsilon, learningRate }
   */
  recordEpisode(e) {
    this.episodes.push({
      episode: e.episode,
      reward: e.reward,
      moves: e.moves,
      result: e.result,            // 'win' | 'loss' | 'draw'
      loss: e.loss ?? 0,
      epsilon: e.epsilon,
      learningRate: e.learningRate,
    });
    if (e.result === 'win') this.wins++;
    else if (e.result === 'loss') this.losses++;
    else this.draws++;
    this.totalReward += e.reward;
    this.totalMoves += e.moves;
    if (e.loss != null) this.lossHistory.push(e.loss);
  }

  /** Latest episode number (0 before training). */
  get episodeCount() {
    return this.episodes.length;
  }

  /** Running rates over all recorded episodes. */
  get winRate() {
    return this.episodeCount ? this.wins / this.episodeCount : 0;
  }

  get lossRate() {
    return this.episodeCount ? this.losses / this.episodeCount : 0;
  }

  get drawRate() {
    return this.episodeCount ? this.draws / this.episodeCount : 0;
  }

  get averageReward() {
    return this.episodeCount ? this.totalReward / this.episodeCount : 0;
  }

  get averageMoves() {
    return this.episodeCount ? this.totalMoves / this.episodeCount : 0;
  }

  get averageLoss() {
    if (!this.lossHistory.length) return 0;
    const last = this.lossHistory.slice(-50);
    return last.reduce((a, b) => a + b, 0) / last.length;
  }

  /** Last N episodes as arrays for charting. */
  chartSeries(windowSize = 500) {
    const recent = this.episodes.slice(-windowSize);
    const pick = key => recent.map(e => e[key]);
    return {
      labels: pick('episode'),
      reward: pick('reward'),
      moves: pick('moves'),
      loss: pick('loss'),
      epsilon: pick('epsilon'),
      learningRate: pick('learningRate'),
    };
  }

  toJSON() {
    return {
      episodes: this.episodes.slice(-2000),
      wins: this.wins,
      losses: this.losses,
      draws: this.draws,
      totalReward: this.totalReward,
      totalMoves: this.totalMoves,
    };
  }

  static fromJSON(data) {
    const m = new TrainingMetrics();
    if (!data) return m;
    m.episodes = data.episodes || [];
    m.wins = data.wins || 0;
    m.losses = data.losses || 0;
    m.draws = data.draws || 0;
    m.totalReward = data.totalReward || 0;
    m.totalMoves = data.totalMoves || 0;
    return m;
  }
}
