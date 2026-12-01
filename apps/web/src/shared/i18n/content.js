/**
 * content.js — Localized overrides for authored content.
 *
 * Long-form pedagogy ships in its authored language (academy curriculum in
 * Spanish). Short-form content with bounded volume gets per-id override
 * tables: Spanish puzzles, English AI lessons. Missing overrides fall back
 * to the authored text, so content never renders blank.
 */

import { PUZZLE_OVERRIDES_ES } from './content/puzzles.es.js';
import { LESSON_OVERRIDES_EN } from './content/lessons.en.js';

/** Puzzle with title/themeLabel/hints/explanation localized when available. */
export function localizePuzzle(puzzle, locale) {
  if (locale === 'es') {
    const override = PUZZLE_OVERRIDES_ES[puzzle.id];
    if (override) return { ...puzzle, ...override };
  }
  return puzzle;
}

/** AI lesson with title/summary/body localized when available. */
export function localizeLesson(lesson, locale) {
  if (locale === 'en') {
    const override = LESSON_OVERRIDES_EN[lesson.id];
    if (override) return { ...lesson, ...override };
  }
  return lesson;
}
