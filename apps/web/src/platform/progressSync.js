/**
 * progressSync.js — Pure translation between local progress and the account.
 *
 * The local profile stores lessons and exercise attempts in a shape tuned for
 * the UI; the API stores rows. These helpers take a snapshot of the local
 * state and compute which entries the server does not have (or has lower
 * counters for), so signing in can merge offline work with one request
 * instead of hundreds.
 */

export function localProgressSnapshot(state) {
  const lessons = Object.entries(state?.lessons || {}).map(([lessonId, entry]) => ({
    lessonId,
    title: entry?.title ?? null,
    levelId: entry?.levelId ?? null,
    attempts: count(entry?.attempts) || 1,
    bestScore: score(entry?.bestScore),
    completedAt: entry?.completedAt ?? null,
  }));

  const exercises = Object.entries(state?.exercises || {}).map(([key, entry]) => ({
    key,
    attempts: count(entry?.attempts),
    correct: count(entry?.correct),
    firstCorrect: Boolean(entry?.firstCorrect),
    lastAt: entry?.lastAt ?? null,
  }));

  return { lessons, exercises };
}

/** Entries the local profile knows better than the server snapshot. */
export function diffForImport(local, remote) {
  const remoteLessons = new Map(
    (Array.isArray(remote?.lessons) ? remote.lessons : []).map(entry => [entry.lessonId, entry]),
  );
  const remoteExercises = new Map(
    (Array.isArray(remote?.exercises) ? remote.exercises : []).map(entry => [entry.key, entry]),
  );

  const lessons = (local?.lessons || []).filter(entry => {
    const saved = remoteLessons.get(entry.lessonId);
    if (!saved) return true;
    if (entry.attempts > count(saved.attempts)) return true;
    if (entry.bestScore > score(saved.bestScore)) return true;
    return isEarlier(entry.completedAt, saved.completedAt);
  });

  const exercises = (local?.exercises || []).filter(entry => {
    const saved = remoteExercises.get(entry.key);
    if (!saved) return true;
    if (entry.attempts > count(saved.attempts)) return true;
    if (entry.correct > count(saved.correct)) return true;
    if (entry.firstCorrect && !saved.firstCorrect) return true;
    return isLater(entry.lastAt, saved.lastAt);
  });

  return { lessons, exercises };
}

function count(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
}

function score(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : 0;
}

function timeValue(value) {
  if (typeof value !== 'string') return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

function isEarlier(left, right) {
  const a = timeValue(left);
  const b = timeValue(right);
  if (a == null) return false;
  if (b == null) return true;
  return a < b;
}

function isLater(left, right) {
  const a = timeValue(left);
  const b = timeValue(right);
  if (a == null) return false;
  if (b == null) return true;
  return a > b;
}
