/**
 * randomAgent.js — Mode 1: the baseline "no knowledge" agent.
 *
 * Picks a uniformly random legal move. Watching this agent play makes the
 * point that a policy without any learning signal performs terribly.
 */

export class RandomAgent {
  constructor(name = 'Random') {
    this.name = name;
    this.lastExplanation = null;
    this.episodeReward = 0;
  }

  selectMove(state, moves) {
    if (moves.length === 0) return null;
    const index = Math.floor(Math.random() * moves.length);
    const move = moves[index];
    this.lastExplanation = {
      mode: 'random',
      candidates: moves.map(m => ({ move: m, value: 0 })),
      selected: { move, value: 0 },
      reason: 'The Random agent has no policy: every legal move has the same probability (1 / ' + moves.length + ').',
    };
    return { move, value: 0 };
  }

  learnFromReplay() { return 0; }
  endEpisode() {}
  toJSON() { return { kind: 'random', name: this.name }; }
}
