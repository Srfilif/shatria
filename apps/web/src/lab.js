/**
 * lab.js — Application domain container.
 *
 * Owns the long-lived singletons that are independent from any UI framework:
 * the chess game, the reinforcement-learning agent, the trainer, the learner
 * profile and the content store.
 *
 * The React layer injects three callbacks:
 *   navigate(sectionId) — router navigation
 *   refresh()           — ask the UI to re-read lab state
 *   notify(...)         — toast feedback
 *
 * Keeping this module free of React and of DOM ownership is what lets the UI
 * be replaced without touching the engine, the academy, tactics or storage.
 */

import { ChessGame } from './chess/game.js';
import { RLAgent, DEFAULT_HYPERPARAMS } from './ai/agent.js';
import { RandomAgent } from './ai/randomAgent.js';
import { HeuristicAgent } from './ai/heuristicAgent.js';
import { MinimaxAgent } from './ai/minimaxAgent.js';
import { DEFAULT_REWARDS } from './ai/rewardSystem.js';
import { BOT_LEVELS, chooseBotMove } from './ai/botLevels.js';
import { Trainer } from './training/trainer.js';
import { TrainingMetrics } from './training/metrics.js';
import { storage } from './storage/storage.js';
import { profile } from './platform/profile.js';
import { ContentStore, withCustomLessons } from './platform/contentStore.js';
import { TacticsTrainer } from './platform/tactics.js';
import { LEVELS } from './academy/curriculum.js';

export class ChessAILab {
  constructor() {
    // --- Core singletons -------------------------------------------------
    this.game = new ChessGame();

    this.profile = profile;
    this.contentStore = new ContentStore();
    this.tacticsTrainer = new TacticsTrainer(profile);

    this.settings = {
      chessMode: 'pvp',       // 'pvp' | 'pvb'
      playerColor: 'w',
      botKind: 'level-3',     // named bot level, or a lab agent below
      difficulty: 2,
      thinkingMode: true,
      explainAI: true,
      allowUndo: true,
      theme: 'dark',
      ...(storage.loadSettings({})),
    };

    this.rewards = { ...DEFAULT_REWARDS, ...(storage.loadRewards({})) };
    // episodes/maxMoves belong to the trainer but live here so the Training
    // panel can edit and persist them together with the agent settings.
    this.hyperparams = {
      episodes: 300, maxMoves: 120,
      ...DEFAULT_HYPERPARAMS,
      ...(storage.loadHyperparams({})),
    };

    this.agent = this.buildAgent();
    this.loadSavedModel();

    this.trainerConfig = {
      episodes: this.hyperparams.episodes || 300,
      maxMoves: 120,
      opponent: 'self',
      speedMs: 0,
    };
    this.trainer = new Trainer(this.agent, this.trainerConfig, snapshot => {
      this.onTrainingProgress(snapshot);
    });

    this.lastDecision = null;
    this.trainingUI = null;
    this.academyFocusLessonId = null;
    this.tacticsFocusPuzzleId = null;

    // Injected by the React shell.
    this.navigate = () => {};
    this.refresh = () => {};
    this._refreshListeners = new Set();

    // Restore recorded episodes (after trainer exists) so charts survive reloads.
    this.restoreMetrics();
  }

  // -------------------------------------------------------------- agent mgmt
  buildAgent() {
    return new RLAgent(this.rewards, this.hyperparams);
  }

  loadSavedModel() {
    const data = storage.loadModel();
    if (!data || !data.network) return false;
    try {
      this.agent = RLAgent.fromJSON(data);
      this.agent.rewards = { ...this.rewards };
      return true;
    } catch (err) {
      console.warn('Could not restore model:', err);
      return false;
    }
  }

  /** Restore recorded episodes so charts survive a reload (after trainer exists). */
  restoreMetrics() {
    const data = storage.loadMetrics();
    if (!data) return;
    this.trainer.metrics = TrainingMetrics.fromJSON(data);
    const episodes = this.trainer.metrics.episodeCount;
    if (episodes > 0) this.trainer.currentEpisode = episodes;
  }

  rebuildAgent() {
    this.agent = this.buildAgent();
    this.trainer.agent = this.agent;
    // Re-sync hyperparams from the UI state.
    Object.assign(this.agent.hyperparams, this.hyperparams);
  }

  // -------------------------------------------------------------- persistence
  saveSettings() { storage.saveSettings(this.settings); }
  saveRewards() { storage.saveRewards(this.agent.rewards); }
  saveHyperparams() { storage.saveHyperparams(this.agent.hyperparams); }
  saveModel() {
    storage.saveModel(this.agent);
    storage.saveMetrics(this.trainer.metrics);
  }
  clearModel() { storage.clearModel(); }

  resetRewards() {
    this.agent.rewards = { ...DEFAULT_REWARDS };
    this.saveRewards();
  }

  exportModel() { storage.exportModelFile(this.agent); }

  importModel(fileInput) {
    // Opens the file picker — the input lives in the training panel.
    fileInput?.click();
  }

  importModelFromFile(file) {
    return storage.importModelFile(file).then(data => {
      this.agent = RLAgent.fromJSON(data);
      this.trainer.agent = this.agent;
      this.saveModel();
      this.refresh();
      return this.agent.network.sizes.join('-');
    });
  }

  // -------------------------------------------------------------- bot bridge
  /**
   * Called by the Play panel when the bot must move.
   * Returns { move, candidates?, reason?, baseFeatures? } or null.
   */
  playBotMove(kind, state, moves) {
    if (!moves.length) return null;
    let agent;
    let pick;

    const namedLevel = BOT_LEVELS.find(level => level.id === kind);
    if (namedLevel) {
      const chosen = chooseBotMove(namedLevel, state, moves);
      if (!chosen) return null;
      return {
        move: chosen.move,
        candidates: chosen.candidates || null,
        reason: chosen.blundered
          ? `${namedLevel.name} chose a deliberately weaker move (${namedLevel.description}).`
          : `${namedLevel.name} searched at depth ${namedLevel.depth}. ${namedLevel.description}`,
        baseFeatures: this.agent.encode(state),
        stats: chosen.stats || null,
        level: namedLevel,
        blundered: chosen.blundered,
      };
    }

    if (kind === 'random') {
      agent = new RandomAgent();
      pick = agent.selectMove(state, moves);
    } else if (kind === 'heuristic') {
      agent = new HeuristicAgent();
      pick = agent.selectMove(state, moves);
    } else if (kind === 'minimax') {
      agent = new MinimaxAgent(2 + (this.settings.difficulty || 1));
      pick = agent.selectMove(state, moves);
    } else if (kind === 'rl' || kind === 'nn') {
      // RL / "pure NN" share the trained value network (nn = no exploration).
      agent = this.agent;
      pick = agent.selectMove(state, moves, kind !== 'nn');
    } else {
      agent = new HeuristicAgent();
      pick = agent.selectMove(state, moves);
    }
    if (!pick) return null;

    return {
      move: pick.move,
      candidates: agent.lastExplanation?.candidates || null,
      reason: agent.lastExplanation?.reason || '',
      baseFeatures: this.agent.encode(state),
      stats: agent.stats || null,
    };
  }

  /** Curriculum with published custom lessons merged in. */
  levels() {
    return withCustomLessons(LEVELS, this.contentStore.publishedLessons());
  }

  recordGameResult(result, winner) {
    // Persist finished games (small log for the Statistics section).
    const games = storage.loadGames();
    games.push({
      date: new Date().toISOString(),
      result,
      winner,
      moves: this.game.history.length,
      mode: this.settings.chessMode,
      bot: this.settings.botKind,
    });
    storage.saveGames(games);
  }

  // -------------------------------------------------------------- training
  onTrainingProgress(snapshot) {
    // Persist checkpoints every 25 episodes so progress survives reloads.
    if (snapshot.episode > 0 && snapshot.episode % 25 === 0) this.saveModel();
    this.trainingUI?.refreshAll?.();
  }

  attachTrainingPanel(ui) {
    this.trainingUI = ui;
  }

  detachTrainingPanel(ui) {
    if (this.trainingUI === ui) this.trainingUI = null;
  }

  // -------------------------------------------------------------- UI bridge
  /** Subscribe to explicit "state changed, re-read" signals from the lab. */
  onChange(listener) {
    this._refreshListeners.add(listener);
    return () => this._refreshListeners.delete(listener);
  }

  emitRefresh() {
    this._refreshListeners.forEach(listener => listener());
  }
}

let instance = null;

/** Shared singleton: every route and every test operates on the same lab. */
export function getLab() {
  if (!instance) instance = new ChessAILab();
  return instance;
}
