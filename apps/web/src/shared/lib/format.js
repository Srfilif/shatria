/**
 * format.js — Locale-free numeric formatting.
 *
 * Locale-aware formatting (dates, relative time, percents) lives in
 * `useI18n()`; only the locale-independent stopwatch stays here.
 */

export function formatTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = String(Math.floor(total / 60)).padStart(2, '0');
  const seconds = String(total % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}
