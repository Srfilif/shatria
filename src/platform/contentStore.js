/**
 * contentStore.js — Local content authoring for the admin panel.
 *
 * This is a real content workflow for the static build: drafts, validation,
 * publish/unpublish, version snapshots and restore. It is intentionally
 * local-only; a server-backed CMS with roles/audit is a Phase 8 backend task.
 */

import { LEVELS } from '../academy/curriculum.js';
import { validateFen, validateUciLine } from '../chess/notation.js';

export const CONTENT_KEY = 'chess-platform.content.v1';
const MAX_VERSIONS = 20;

export function createContentMemoryStorage(initial = null) {
  const map = new Map();
  if (initial) map.set(CONTENT_KEY, initial);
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
  } catch { /* ignore */ }
  return createContentMemoryStorage();
}

const DEFAULT_STATE = { version: 1, items: {} };

const STEP_TYPES = new Set(['read', 'multiple-choice', 'true-false', 'board-move', 'explore-piece', 'square', 'order']);

/** Validate an authored lesson before it can be saved/published. */
export function validateLesson(lesson) {
  const errors = [];
  if (!lesson || typeof lesson !== 'object') return { valid: false, errors: ['Lesson is empty'] };
  if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(lesson.id || '')) {
    errors.push('id must be 3–61 lowercase letters, digits or hyphens');
  }
  if (!lesson.title || String(lesson.title).trim().length < 3) errors.push('title is required');
  if (!Array.isArray(lesson.steps) || lesson.steps.length === 0) errors.push('at least one step is required');

  (lesson.steps || []).forEach((step, index) => {
    const tag = `step ${index + 1}`;
    if (!STEP_TYPES.has(step.type)) {
      errors.push(`${tag}: unknown type "${step.type}"`);
      return;
    }
    if (step.type === 'read') {
      if (!step.title || !step.text) errors.push(`${tag}: read steps need title and text`);
      if (step.board?.fen && !validateFen(step.board.fen).valid) {
        errors.push(`${tag}: invalid board FEN`);
      }
    }
    if (step.type === 'multiple-choice') {
      if (!step.question) errors.push(`${tag}: question is required`);
      if (!Array.isArray(step.options) || step.options.length < 2) errors.push(`${tag}: at least 2 options`);
      if (typeof step.answer !== 'number' || step.answer < 0 || step.answer >= (step.options?.length || 0)) {
        errors.push(`${tag}: answer index is out of range`);
      }
    }
    if (step.type === 'true-false') {
      if (!step.statement) errors.push(`${tag}: statement is required`);
      if (typeof step.answer !== 'boolean') errors.push(`${tag}: answer must be boolean`);
    }
    if (step.type === 'square' && !/^[a-h][1-8]$/.test(step.answer || '')) {
      errors.push(`${tag}: answer must be a square like e4`);
    }
    if (step.type === 'order' && (!Array.isArray(step.items) || step.items.length < 2)) {
      errors.push(`${tag}: order steps need at least 2 items`);
    }
    if (step.type === 'explore-piece' && !validateFen(step.fen).valid) {
      errors.push(`${tag}: invalid FEN`);
    }
    if (step.type === 'board-move') {
      const fenCheck = validateFen(step.fen);
      if (!fenCheck.valid) errors.push(`${tag}: ${fenCheck.errors.join('; ')}`);
      if (!Array.isArray(step.solution) || step.solution.length === 0) {
        errors.push(`${tag}: solution must be a UCI line`);
      } else {
        const lineCheck = validateUciLine(step.fen, step.solution, { expectMate: step.mateIn === 1 });
        if (!lineCheck.valid) errors.push(`${tag}: ${lineCheck.errors.join('; ')}`);
      }
    }
  });

  return { valid: errors.length === 0, errors };
}

export class ContentStore {
  constructor({ storage = browserStorage() } = {}) {
    this.storage = storage;
    this.state = this.load();
  }

  load() {
    let raw = null;
    try { raw = this.storage.getItem(CONTENT_KEY); } catch { raw = null; }
    if (!raw) return { ...DEFAULT_STATE, items: {} };
    try {
      const parsed = JSON.parse(raw);
      return { version: 1, items: parsed.items || {} };
    } catch {
      return { ...DEFAULT_STATE, items: {} };
    }
  }

  save() {
    try {
      this.storage.setItem(CONTENT_KEY, JSON.stringify(this.state));
      return true;
    } catch (err) {
      console.warn('[content] could not persist:', err);
      return false;
    }
  }

  list() {
    return Object.values(this.state.items)
      .slice()
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  get(id) {
    return this.state.items[id] || null;
  }

  /**
   * Create or update a draft. Previous content is kept as a version snapshot.
   * Returns { ok, errors, item }.
   */
  saveDraft(lesson, { note = '' } = {}) {
    const check = validateLesson(lesson);
    if (!check.valid) return { ok: false, errors: check.errors };

    const existing = this.state.items[lesson.id];
    const now = new Date().toISOString();
    const data = JSON.parse(JSON.stringify(lesson));
    const versions = existing ? [...(existing.versions || [])] : [];
    if (existing) {
      versions.unshift({
        version: (existing.versions?.length || 0) + 1,
        at: now,
        note: note || 'Autosave before edit',
        data: JSON.parse(JSON.stringify(existing.lesson)),
      });
    }

    this.state.items[lesson.id] = {
      id: lesson.id,
      lesson: data,
      levelId: Number(lesson.levelId ?? 0),
      unitTitle: lesson.unitTitle || 'Tus lecciones',
      status: existing?.status || 'draft',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      publishedAt: existing?.publishedAt || null,
      versions: versions.slice(0, MAX_VERSIONS),
    };
    this.save();
    return { ok: true, errors: [], item: this.state.items[lesson.id] };
  }

  publish(id) {
    const item = this.state.items[id];
    if (!item) return { ok: false, error: 'Content not found' };
    const check = validateLesson(item.lesson);
    if (!check.valid) return { ok: false, error: check.errors.join('; ') };
    item.status = 'published';
    item.publishedAt = new Date().toISOString();
    item.updatedAt = item.publishedAt;
    this.save();
    return { ok: true };
  }

  unpublish(id) {
    const item = this.state.items[id];
    if (!item) return { ok: false, error: 'Content not found' };
    item.status = 'draft';
    item.updatedAt = new Date().toISOString();
    this.save();
    return { ok: true };
  }

  remove(id) {
    if (!this.state.items[id]) return false;
    delete this.state.items[id];
    this.save();
    return true;
  }

  versions(id) {
    return this.state.items[id]?.versions || [];
  }

  restoreVersion(id, versionNumber) {
    const item = this.state.items[id];
    if (!item) return { ok: false, error: 'Content not found' };
    const version = (item.versions || []).find(v => v.version === versionNumber);
    if (!version) return { ok: false, error: 'Version not found' };
    const check = validateLesson(version.data);
    if (!check.valid) return { ok: false, error: check.errors.join('; ') };
    // Keep the current content as a new snapshot before restoring.
    item.versions.unshift({
      version: (item.versions?.length || 0) + 1,
      at: new Date().toISOString(),
      note: `Before restoring version ${versionNumber}`,
      data: JSON.parse(JSON.stringify(item.lesson)),
    });
    item.lesson = JSON.parse(JSON.stringify(version.data));
    item.updatedAt = new Date().toISOString();
    item.status = 'draft';
    this.save();
    return { ok: true };
  }

  publishedLessons() {
    return this.list()
      .filter(item => item.status === 'published')
      .map(item => ({ ...item.lesson, levelId: item.levelId }));
  }

  exportJson() {
    return JSON.stringify(this.state, null, 2);
  }

  importJson(text) {
    let parsed;
    try { parsed = typeof text === 'string' ? JSON.parse(text) : text; } catch {
      throw new Error('Invalid content file: not valid JSON');
    }
    if (!parsed?.items || typeof parsed.items !== 'object') {
      throw new Error('Invalid content file: missing items');
    }
    const items = {};
    for (const [id, item] of Object.entries(parsed.items)) {
      const check = validateLesson(item.lesson);
      if (!check.valid) throw new Error(`Invalid lesson "${id}": ${check.errors.join('; ')}`);
      items[id] = item;
    }
    this.state = { version: 1, items };
    this.save();
    return Object.keys(items).length;
  }
}

/**
 * Merge published custom lessons into the curriculum without mutating the
 * built-in data. Custom lessons are appended as an extra unit per level.
 */
export function withCustomLessons(levels = LEVELS, customLessons = []) {
  const cloned = levels.map(level => ({
    ...level,
    units: level.units.map(unit => ({ ...unit, lessons: unit.lessons.slice() })),
  }));

  const byLevel = new Map();
  for (const lesson of customLessons) {
    const levelId = Number(lesson.levelId ?? 0);
    if (!byLevel.has(levelId)) byLevel.set(levelId, []);
    byLevel.get(levelId).push(lesson);
  }

  for (const [levelId, lessons] of byLevel) {
    const level = cloned.find(l => l.id === levelId);
    if (!level) continue;
    level.units.push({
      id: `u${levelId}-custom`,
      title: 'Tus lecciones',
      description: 'Contenido creado en el panel de administración.',
      lessons: lessons.map(l => ({
        ...l,
        steps: l.steps,
        xp: Number(l.xp) || 30,
        objectives: l.objectives || [],
      })),
    });
  }
  return cloned;
}
