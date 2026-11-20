/**
 * botLevels.js — Named opponents with coherent, configurable strength.
 *
 * Strength = search depth + a deliberate blunder probability. This is honest:
 * a "beginner" is not a strong engine pretending to be weak with random noise,
 * it is a shallow search that sometimes chooses a random legal move.
 */

import { MinimaxAgent } from './minimaxAgent.js';

export const BOT_LEVELS = [
  {
    id: 'level-1',
    name: 'Absolute beginner',
    icon: '🐣',
    rating: 400,
    depth: 0,
    blunderRate: 1,
    description: 'Random legal moves. Perfect for learning how pieces move.',
  },
  {
    id: 'level-2',
    name: 'Beginner',
    icon: '🌱',
    rating: 700,
    depth: 1,
    blunderRate: 0.45,
    description: 'Looks one move ahead but often misses simple threats.',
  },
  {
    id: 'level-3',
    name: 'Easy',
    icon: '🙂',
    rating: 1000,
    depth: 1,
    blunderRate: 0.2,
    description: 'Takes free material and avoids obvious blunders.',
  },
  {
    id: 'level-4',
    name: 'Intermediate',
    icon: '🧐',
    rating: 1300,
    depth: 2,
    blunderRate: 0.08,
    description: 'Two-ply search with quiescence: punishes loose pieces.',
  },
  {
    id: 'level-5',
    name: 'Advanced',
    icon: '😎',
    rating: 1600,
    depth: 3,
    blunderRate: 0.02,
    description: 'Deeper search and better tactics. Few mistakes.',
  },
  {
    id: 'level-6',
    name: 'Expert',
    icon: '🤖',
    rating: 1900,
    depth: 4,
    blunderRate: 0,
    description: 'Full four-ply search. Strong for a browser opponent.',
  },
];

export const DEFAULT_BOT_LEVEL = 'level-3';

export function getBotLevel(id) {
  return BOT_LEVELS.find(level => level.id === id) || BOT_LEVELS[2];
}

/** Deterministic RNG for tests: mulberry32. */
export function seededRandom(seed = 1) {
  let a = seed >>> 0;
  return function next() {
    a += 0x6D2B79F5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Choose a move for a named level.
 * @returns {{ move, level, blundered, stats, agent } | null}
 */
export function chooseBotMove(levelOrId, state, moves, { rng = Math.random } = {}) {
  if (!moves || !moves.length) return null;
  const level = typeof levelOrId === 'string' ? getBotLevel(levelOrId) : levelOrId;
  if (moves.length === 1) {
    return { move: moves[0], level, blundered: false, stats: null, agent: null };
  }

  if (level.depth <= 0) {
    const move = moves[Math.floor(rng() * moves.length)];
    return { move, level, blundered: true, stats: null, agent: null };
  }

  if (level.blunderRate > 0 && rng() < level.blunderRate) {
    const move = moves[Math.floor(rng() * moves.length)];
    return { move, level, blundered: true, stats: null, agent: null };
  }

  const agent = new MinimaxAgent(level.depth);
  const pick = agent.selectMove(state, moves);
  if (!pick) return null;
  return {
    move: pick.move,
    level,
    blundered: false,
    stats: agent.stats,
    agent,
    candidates: agent.lastExplanation?.candidates || [],
  };
}
