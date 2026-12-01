/**
 * storage.js — Persistence layer (localStorage).
 *
 * Stores: trained model + hyperparams, reward config, user settings,
 * metrics, experiments and the agent memory. Also handles model
 * export/import as a downloadable JSON file.
 */

const PREFIX = 'chess-ai-lab.';

const KEYS = {
  model: PREFIX + 'model.v1',
  metrics: PREFIX + 'metrics.v1',
  rewards: PREFIX + 'rewards.v1',
  settings: PREFIX + 'settings.v1',
  hyperparams: PREFIX + 'hyperparams.v1',
  games: PREFIX + 'games.v1',
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    console.warn('[storage] write failed for', key);
    return false;
  }
}

export const storage = {
  saveModel(agent) {
    return write(KEYS.model, agent.toJSON());
  },

  loadModel() {
    return read(KEYS.model, null);
  },

  clearModel() {
    localStorage.removeItem(KEYS.model);
    localStorage.removeItem(KEYS.metrics);
  },

  saveMetrics(metrics) {
    return write(KEYS.metrics, metrics.toJSON ? metrics.toJSON() : metrics);
  },

  loadMetrics() {
    return read(KEYS.metrics, null);
  },

  saveRewards(rewards) {
    return write(KEYS.rewards, rewards);
  },

  loadRewards(fallback) {
    return read(KEYS.rewards, fallback);
  },

  saveHyperparams(hp) {
    return write(KEYS.hyperparams, hp);
  },

  loadHyperparams(fallback) {
    return read(KEYS.hyperparams, fallback);
  },

  saveSettings(settings) {
    return write(KEYS.settings, settings);
  },

  loadSettings(fallback) {
    return read(KEYS.settings, fallback);
  },

  saveGames(games) {
    return write(KEYS.games, games.slice(-20));
  },

  loadGames() {
    return read(KEYS.games, []);
  },

  /** Download the model as a JSON file. */
  exportModelFile(agent) {
    const blob = new Blob([JSON.stringify(agent.toJSON(), null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chess-ai-model-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },

  /** Read a model JSON file selected by the user. Returns a promise. */
  importModelFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          resolve(JSON.parse(reader.result));
        } catch (err) {
          reject(new Error('Invalid model file: ' + err.message));
        }
      };
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsText(file);
    });
  },
};
