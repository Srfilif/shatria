/**
 * replayMemory.js — Experience Replay buffer.
 *
 * Reinforcement Learning agents learn from *experiences*:
 *
 *   (state, action, reward, nextState, done)
 *
 * Instead of learning from each experience immediately, experiences are
 * stored in a buffer and sampled randomly. Random sampling breaks the
 * correlation between consecutive positions, which stabilizes learning.
 */

/** Maximum number of experiences kept. Older ones are overwritten. */
export const MEMORY_CAPACITY = 5000;

export class ReplayMemory {
  constructor(capacity = MEMORY_CAPACITY) {
    this.capacity = capacity;
    this.experiences = [];
  }

  /** Store one experience tuple. */
  add(experience) {
    this.experiences.push(experience);
    if (this.experiences.length > this.capacity) {
      this.experiences.shift(); // forget the oldest — a circular buffer
    }
  }

  get size() {
    return this.experiences.length;
  }

  get isEmpty() {
    return this.experiences.length === 0;
  }

  /** One uniformly random experience (or null when empty). */
  sample() {
    if (this.isEmpty) return null;
    return this.experiences[Math.floor(Math.random() * this.experiences.length)];
  }

  /** A batch of `n` random experiences. */
  sampleBatch(n) {
    const batch = [];
    for (let i = 0; i < n; i++) {
      const exp = this.sample();
      if (exp) batch.push(exp);
    }
    return batch;
  }

  /** Most recent experiences (shown in the Agent Memory panel). */
  recent(n = 10) {
    return this.experiences.slice(-n).reverse();
  }

  clear() {
    this.experiences = [];
  }

  /** Persist with the model. */
  toJSON() {
    return { capacity: this.capacity, experiences: this.experiences.slice(-500) };
  }

  static fromJSON(data) {
    const mem = new ReplayMemory(data.capacity || MEMORY_CAPACITY);
    mem.experiences = Array.isArray(data.experiences) ? data.experiences : [];
    return mem;
  }
}
