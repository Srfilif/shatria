/**
 * profile.js — Persisted learner profile and progression.
 *
 * One real domain model, one storage key, with schema migration and an
 * injectable clock/storage so it can be tested outside the browser.
 *
 * localStorage is a limitation of the static build, not of the model: the
 * shape is designed to be moved to a server table later without UI changes.
 */

import {
  ACHIEVEMENTS,
  MISSION_TEMPLATES,
  levelInfo,
  achievementViews,
  missionViews,
  nextLesson,
} from './gamification.js';

export const PROFILE_KEY = 'chess-platform.profile.v1';
export const SCHEMA_VERSION = 1;

export function createMemoryStorage(initial = null) {
  const map = new Map();
  if (initial) map.set(PROFILE_KEY, initial);
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: key => { map.delete(key); },
    _map: map,
  };
}

function browserStorage() {
  try {
    if (typeof localStorage !== 'undefined'
      && typeof localStorage.getItem === 'function'
      && typeof localStorage.setItem === 'function') return localStorage;
  } catch { /* privacy mode */ }
  return createMemoryStorage();
}

/** Local calendar day, not UTC: streaks must follow the learner's day. */
export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function previousDayKey(date = new Date()) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() - 1);
  return dayKey(copy);
}

function defaultState(now) {
  const today = dayKey(now);
  return {
    version: SCHEMA_VERSION,
    user: {
      name: 'Learner',
      avatar: '♟',
      joinedAt: now.toISOString(),
    },
    xp: 0,
    streak: { current: 0, best: 0, lastActive: null },
    daily: {
      date: today,
      xp: 0,
      lessons: 0,
      tactics: 0,
      tacticAttempts: 0,
      games: 0,
      exercises: 0,
      missionsClaimed: [],
    },
    lessons: {},
    exercises: {},
    tactics: {
      rating: 800,
      attempts: 0,
      solved: 0,
      streak: 0,
      bestStreak: 0,
      failed: {},
      solvedIds: {},
      history: [],
    },
    games: {
      played: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      byMode: {},
      accuracySum: 0,
      accuracyCount: 0,
      history: [],
      lastPgn: null,
    },
    achievements: {},
    activity: [],
    settings: {
      dailyGoalXp: 50,
      reminders: false,
      boardSounds: false,
    },
  };
}

function mergeDefaults(loaded, defaults) {
  if (!loaded || typeof loaded !== 'object') return defaults;
  const merged = { ...defaults, ...loaded };
  for (const key of Object.keys(defaults)) {
    if (defaults[key] && typeof defaults[key] === 'object' && !Array.isArray(defaults[key])) {
      merged[key] = { ...defaults[key], ...(loaded[key] || {}) };
    }
  }
  // Nested objects that gained fields over time.
  merged.streak = { ...defaults.streak, ...(loaded.streak || {}) };
  merged.daily = { ...defaults.daily, ...(loaded.daily || {}) };
  merged.tactics = { ...defaults.tactics, ...(loaded.tactics || {}) };
  merged.games = { ...defaults.games, ...(loaded.games || {}) };
  merged.settings = { ...defaults.settings, ...(loaded.settings || {}) };
  merged.version = SCHEMA_VERSION;
  return merged;
}

export class ProfileStore {
  /**
   * @param {object} options { storage, now }
   */
  constructor({ storage = browserStorage(), now = () => new Date() } = {}) {
    this.storage = storage;
    this.now = now;
    this.state = this.load();
    this._rolloverDay();
  }

  load() {
    const defaults = defaultState(this.now());
    let raw = null;
    try {
      raw = this.storage.getItem(PROFILE_KEY);
    } catch {
      raw = null;
    }
    if (!raw) {
      this._write(defaults);
      return defaults;
    }
    try {
      const parsed = JSON.parse(raw);
      return mergeDefaults(parsed, defaults);
    } catch (err) {
      console.warn('[profile] corrupt profile, starting fresh:', err);
      this._write(defaults);
      return defaults;
    }
  }

  save() {
    return this._write(this.state);
  }

  _write(state) {
    try {
      this.storage.setItem(PROFILE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.warn('[profile] could not persist profile:', err);
      return false;
    }
  }

  _today() {
    return dayKey(this.now());
  }

  _rolloverDay() {
    const today = this._today();
    if (this.state.daily.date === today) return false;
    this.state.daily = {
      date: today,
      xp: 0,
      lessons: 0,
      tactics: 0,
      tacticAttempts: 0,
      games: 0,
      exercises: 0,
      missionsClaimed: [],
    };
    this.save();
    return true;
  }

  /** Streak value the UI should show (expires when a day is missed). */
  get currentStreak() {
    if (!this.state.streak.lastActive) return 0;
    const today = this._today();
    if (this.state.streak.lastActive === today) return this.state.streak.current;
    if (this.state.streak.lastActive === previousDayKey(this.now())) {
      return this.state.streak.current;
    }
    return 0;
  }

  _touchActivity() {
    this._rolloverDay();
    const today = this._today();
    if (this.state.streak.lastActive === today) return;
    const yesterday = previousDayKey(this.now());
    this.state.streak.current = this.state.streak.lastActive === yesterday
      ? this.state.streak.current + 1
      : 1;
    this.state.streak.lastActive = today;
    this.state.streak.best = Math.max(this.state.streak.best, this.state.streak.current);
  }

  _addXp(amount, label) {
    const xp = Math.max(0, Math.round(amount));
    if (!xp) return 0;
    this._rolloverDay();
    this.state.xp += xp;
    this.state.daily.xp += xp;
    this.state.activity.unshift({
      at: this.now().toISOString(),
      label,
      xp,
    });
    this.state.activity = this.state.activity.slice(0, 60);
    return xp;
  }

  _checkAchievements() {
    let awarded = [];
    let guard = 0;
    do {
      awarded = [];
      for (const achievement of ACHIEVEMENTS) {
        if (this.state.achievements[achievement.id]) continue;
        let earned = false;
        try { earned = Boolean(achievement.check(this.state)); } catch { earned = false; }
        if (!earned) continue;
        this.state.achievements[achievement.id] = this.now().toISOString();
        this._addXp(achievement.xp, `Achievement: ${achievement.title}`);
        awarded.push(achievement);
      }
      guard++;
    } while (awarded.length && guard < 10);
    return awarded;
  }

  awardXp(amount, label = 'XP') {
    const before = levelInfo(this.state.xp).level;
    const xp = this._addXp(amount, label);
    const achievements = this._checkAchievements();
    this.save();
    const after = levelInfo(this.state.xp).level;
    return { xp, achievements, leveledUp: after > before, level: after };
  }

  get level() {
    return levelInfo(this.state.xp);
  }

  /** First-ever completion earns the lesson XP; replays earn 25%. */
  completeLesson(lesson, { score = 1 } = {}) {
    this._touchActivity();
    this._rolloverDay();
    const firstTime = !this.state.lessons[lesson.id];
    const previous = this.state.lessons[lesson.id];
    const baseXp = lesson.xp || 40;
    const xp = firstTime ? baseXp : Math.max(5, Math.round(baseXp * 0.25));

    this.state.lessons[lesson.id] = {
      completedAt: this.now().toISOString(),
      attempts: (previous?.attempts || 0) + 1,
      bestScore: Math.max(previous?.bestScore || 0, score),
      levelId: lesson.levelId ?? null,
    };
    this.state.daily.lessons += 1;
    const beforeLevel = levelInfo(this.state.xp).level;
    this._addXp(xp, `Lesson: ${lesson.title}`);
    const achievements = this._checkAchievements();
    this.save();
    return {
      firstTime,
      xp,
      achievements,
      leveledUp: levelInfo(this.state.xp).level > beforeLevel,
    };
  }

  /** Record one exercise answer. XP is only given for the first correct one. */
  recordExercise(exerciseKey, correct) {
    if (!exerciseKey) return { xp: 0 };
    this._touchActivity();
    this._rolloverDay();
    const entry = this.state.exercises[exerciseKey] || { attempts: 0, correct: 0, firstCorrect: false };
    entry.attempts += 1;
    let xp = 0;
    if (correct) {
      entry.correct += 1;
      this.state.daily.exercises += 1;
      if (!entry.firstCorrect) {
        entry.firstCorrect = true;
        xp = 2;
        this._addXp(xp, 'Exercise correct');
      }
    }
    entry.lastAt = this.now().toISOString();
    this.state.exercises[exerciseKey] = entry;
    this._checkAchievements();
    this.save();
    return { xp, firstCorrect: entry.firstCorrect };
  }

  /**
   * Glicko-lite / Elo rating update for tactics.
   * K is 32; the puzzle rating comes from the puzzle data.
   */
  recordTactic(puzzle, { solved, timeMs = 0, hintsUsed = 0 } = {}) {
    this._touchActivity();
    this._rolloverDay();
    const tactics = this.state.tactics;
    const expected = 1 / (1 + Math.pow(10, ((puzzle.rating || 800) - tactics.rating) / 400));
    const K = 32;
    const score = solved ? 1 : 0;
    const ratingBefore = tactics.rating;
    tactics.rating = Math.max(100, Math.round(tactics.rating + K * (score - expected)));

    tactics.attempts += 1;
    let xp = 0;
    if (solved) {
      const firstSolve = !tactics.solvedIds[puzzle.id];
      tactics.solved++;
      tactics.streak += 1;
      tactics.bestStreak = Math.max(tactics.bestStreak, tactics.streak);
      delete tactics.failed[puzzle.id];
      if (firstSolve) {
        tactics.solvedIds[puzzle.id] = this.now().toISOString();
        xp = 15 + Math.min(15, Math.round((puzzle.rating || 800) / 200));
      } else {
        xp = 4;
      }
      this.state.daily.tactics += 1;
      this._addXp(xp, `Tactic solved: ${puzzle.title || puzzle.id}`);
    } else {
      tactics.streak = 0;
      const failed = tactics.failed[puzzle.id] || { attempts: 0 };
      tactics.failed[puzzle.id] = {
        attempts: failed.attempts + 1,
        lastAt: this.now().toISOString(),
      };
      xp = 0;
    }
    this.state.daily.tacticAttempts += 1;

    tactics.history.unshift({
      at: this.now().toISOString(),
      puzzleId: puzzle.id,
      rating: puzzle.rating || 800,
      solved,
      timeMs,
      hintsUsed,
      ratingBefore,
      ratingAfter: tactics.rating,
    });
    tactics.history = tactics.history.slice(0, 100);

    const achievements = this._checkAchievements();
    this.save();
    return {
      ratingBefore,
      ratingAfter: tactics.rating,
      delta: tactics.rating - ratingBefore,
      streak: tactics.streak,
      xp,
      achievements,
    };
  }

  /**
   * Record a finished game. `outcome` is 'win' | 'loss' | 'draw' from the
   * learner's point of view.
   */
  recordGame({
    outcome, mode = 'pvb', moves = 0, accuracy = null, pgn = null, opponent = '',
    playerColor = 'w', durationMs = null,
  }) {
    this._touchActivity();
    this._rolloverDay();
    const games = this.state.games;
    games.played += 1;
    if (outcome === 'win') games.wins += 1;
    else if (outcome === 'loss') games.losses += 1;
    else games.draws += 1;

    const bucket = games.byMode[mode] || { played: 0, wins: 0, losses: 0, draws: 0 };
    bucket.played += 1;
    if (outcome === 'win') bucket.wins += 1;
    else if (outcome === 'loss') bucket.losses += 1;
    else bucket.draws += 1;
    games.byMode[mode] = bucket;

    if (typeof accuracy === 'number' && Number.isFinite(accuracy)) {
      games.accuracySum += accuracy;
      games.accuracyCount += 1;
    }

    games.history.unshift({
      at: this.now().toISOString(),
      outcome,
      mode,
      opponent,
      playerColor,
      moves,
      accuracy,
      durationMs,
    });
    games.history = games.history.slice(0, 50);

    if (pgn) games.lastPgn = String(pgn).slice(0, 200_000);
    this.state.daily.games += 1;

    const xp = outcome === 'win' ? 20 : outcome === 'draw' ? 12 : 8;
    this._addXp(xp, `Game ${outcome} (${mode})`);
    const achievements = this._checkAchievements();
    this.save();
    return { xp, achievements };
  }

  getMissions() {
    this._rolloverDay();
    return missionViews(this.state);
  }

  claimMission(missionId) {
    this._rolloverDay();
    const mission = this.getMissions().find(m => m.id === missionId);
    if (!mission) return { ok: false, reason: 'Unknown mission', reasonKey: 'unknown' };
    if (!mission.complete) return { ok: false, reason: 'Mission not complete', reasonKey: 'incomplete' };
    if (mission.claimed) return { ok: false, reason: 'Already claimed', reasonKey: 'claimed' };
    this.state.daily.missionsClaimed.push(missionId);
    this._addXp(mission.xp, `Mission: ${mission.title}`);
    const achievements = this._checkAchievements();
    this.save();
    return { ok: true, xp: mission.xp, achievements };
  }

  getAchievements() {
    const before = Object.keys(this.state.achievements).length;
    const newlyEarned = this._checkAchievements();
    if (newlyEarned.length) this.save();
    return { views: achievementViews(this.state), newlyEarned, total: Object.keys(this.state.achievements).length, before };
  }

  /** Derived dashboard numbers. */
  getSummary() {
    this._rolloverDay();
    const s = this.state;
    const totalGoals = this.state.settings.dailyGoalXp || 50;
    const winRate = s.games.played ? s.games.wins / s.games.played : 0;
    return {
      name: s.user.name,
      avatar: s.user.avatar,
      xp: s.xp,
      level: levelInfo(s.xp),
      streak: this.currentStreak,
      bestStreak: s.streak.best,
      dailyXp: s.daily.xp,
      dailyGoalXp: totalGoals,
      dailyProgress: Math.min(1, s.daily.xp / totalGoals),
      lessonsCompleted: Object.keys(s.lessons).length,
      tacticsRating: s.tactics.rating,
      tacticsSolved: s.tactics.solved,
      tacticStreak: s.tactics.streak,
      gamesPlayed: s.games.played,
      wins: s.games.wins,
      losses: s.games.losses,
      draws: s.games.draws,
      winRate,
      accuracy: s.games.accuracyCount ? s.games.accuracySum / s.games.accuracyCount : null,
      achievements: Object.keys(s.achievements).length,
      activity: s.activity,
    };
  }

  /** Next lesson + a concrete practice recommendation. */
  getRecommendation(levels) {
    const next = nextLesson(levels, this.state.lessons);
    const failedTactics = Object.keys(this.state.tactics.failed).length;
    const recentGames = this.state.games.history.slice(0, 3);
    const recentLosses = recentGames.filter(g => g.outcome === 'loss').length;

    let practice = null;
    if (failedTactics > 0) {
      practice = { kind: 'tactics', label: `Review ${failedTactics} failed tactic${failedTactics === 1 ? '' : 's'}` };
    } else if (recentLosses >= 2) {
      practice = { kind: 'analysis', label: 'Analyse your latest games to find repeated mistakes' };
    } else if (this.state.tactics.attempts < 5) {
      practice = { kind: 'tactics', label: 'Start with the daily tactical puzzle' };
    } else {
      practice = { kind: 'game', label: 'Apply what you learned in a game vs the bot' };
    }
    return { next, practice };
  }

  updateSettings(patch) {
    this.state.settings = { ...this.state.settings, ...patch };
    this.save();
    return this.state.settings;
  }

  updateUser({ name, avatar } = {}) {
    if (typeof name === 'string' && name.trim()) this.state.user.name = name.trim().slice(0, 30);
    if (typeof avatar === 'string' && avatar.trim()) this.state.user.avatar = [...avatar.trim()][0];
    this.save();
    return this.state.user;
  }

  exportJson() {
    return JSON.stringify({
      exportedAt: this.now().toISOString(),
      product: 'Chess AI Lab',
      profile: this.state,
    }, null, 2);
  }

  importJson(text) {
    let parsed;
    try {
      parsed = typeof text === 'string' ? JSON.parse(text) : text;
    } catch {
      throw new Error('Invalid profile file: not valid JSON');
    }
    const candidate = parsed?.profile || parsed;
    if (!candidate || typeof candidate !== 'object' || !candidate.user) {
      throw new Error('Invalid profile file: missing profile data');
    }
    this.state = mergeDefaults(candidate, defaultState(this.now()));
    this.state.version = SCHEMA_VERSION;
    this.save();
    return this.getSummary();
  }

  reset() {
    this.state = defaultState(this.now());
    this.save();
    return this.state;
  }
}

/** Convenience singleton for the browser app (not used by tests). */
export const profile = new ProfileStore();
