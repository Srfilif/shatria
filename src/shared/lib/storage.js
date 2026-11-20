/**
 * storage.js — Guarded localStorage access for UI-level keys.
 *
 * Domain persistence (profile, content, model) lives in src/storage and
 * src/platform; these helpers cover the small UI preferences owned by
 * features (theme, analysis depth, arena scoreboard). Every access degrades
 * to the fallback when storage throws (private mode) or is unavailable.
 */

export function readLocalStorage(key, fallback = null) {
  try {
    const value = localStorage.getItem(key);
    return value == null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function writeLocalStorage(key, value) {
  try {
    localStorage.setItem(key, String(value));
    return true;
  } catch {
    return false;
  }
}

export function readLocalJson(key, fallback = null) {
  const raw = readLocalStorage(key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeLocalJson(key, value) {
  return writeLocalStorage(key, JSON.stringify(value));
}
