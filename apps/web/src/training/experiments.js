/**
 * experiments.js — Experiment Lab logic.
 *
 * A/B experiments: train two configurations and compare win rate, average
 * reward and learning speed. Results are saved to localStorage so users can
 * revisit what they discovered.
 */

import { Trainer } from './trainer.js';
import { DEFAULT_REWARDS } from '../ai/rewardSystem.js';

const EXPERIMENTS_KEY = 'chess-ai-lab.experiments.v1';

export const PRESET_EXPERIMENTS = [
  {
    id: 'explore-heavy',
    name: 'Experiment A — ε = 0.9 (heavy exploration)',
    description: 'The agent almost always tries random moves. Expect slow, noisy learning but wide experience.',
    config: { episodes: 150, maxMoves: 80, explorationRate: 0.9, explorationDecay: 0.995, learningRate: 0.005 },
  },
  {
    id: 'exploit-heavy',
    name: 'Experiment B — ε = 0.1 (heavy exploitation)',
    description: 'The agent almost always plays its current best move. Fast to settle, but it may lock onto bad habits.',
    config: { episodes: 150, maxMoves: 80, explorationRate: 0.1, explorationDecay: 0.995, learningRate: 0.005 },
  },
];

export function loadExperiments() {
  try {
    const raw = localStorage.getItem(EXPERIMENTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveExperiment(record) {
  const all = loadExperiments();
  all.unshift(record);
  localStorage.setItem(EXPERIMENTS_KEY, JSON.stringify(all.slice(0, 30)));
  return all;
}

export function deleteExperiment(id) {
  const all = loadExperiments().filter(e => e.id !== id);
  localStorage.setItem(EXPERIMENTS_KEY, JSON.stringify(all));
  return all;
}

/** Run a short self-play training with a given config (promise-based). */
export function runExperiment(config, onTick) {
  return new Promise(resolve => {
    // Import lazily to avoid circular imports in the agent constructor.
    import('../ai/agent.js').then(({ RLAgent, DEFAULT_HYPERPARAMS }) => {
      const hyperparams = { ...DEFAULT_HYPERPARAMS, ...config };
      const agent = new RLAgent({ ...DEFAULT_REWARDS }, hyperparams);
      const trainer = new Trainer(agent, {
        episodes: config.episodes || 100,
        maxMoves: config.maxMoves || 80,
        opponent: 'self',
        speedMs: 0,
      }, snapshot => onTick && onTick(snapshot));

      const finish = () => {
        const s = trainer.snapshot();
        resolve({
          winRate: s.winRate,
          drawRate: s.drawRate,
          averageReward: s.averageReward,
          averageMoves: s.averageMoves,
          episodes: s.episode,
          exploration: s.exploration,
          loss: s.networkLoss,
          episodesPerSecond: s.episode / 1, // informational
        });
      };
      trainer.start();
      // Poll until finished — simple and dependency-free.
      const poll = setInterval(() => {
        if (trainer.status === 'finished') { clearInterval(poll); finish(); }
      }, 250);
      // Safety stop: do not run longer than ~2 minutes per experiment.
      setTimeout(() => { if (trainer.status !== 'finished') trainer.stop(); }, 120000);
    });
  });
}
