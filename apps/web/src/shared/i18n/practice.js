/**
 * practice.js — Maps a practice recommendation ({ kind }) to its message key.
 *
 * The domain returns stable kinds; the words live in the dictionaries.
 * `failedTactics` disambiguates the two tactics variants the same way the
 * domain does (a failed queue always means "review failed" first).
 */

export function practiceMessage(practice, failedTactics) {
  if (!practice) return null;
  if (practice.kind === 'tactics' && failedTactics > 0) {
    return { key: 'practice.reviewFailed', count: failedTactics };
  }
  if (practice.kind === 'tactics') return { key: 'practice.daily', count: 0 };
  if (practice.kind === 'analysis') return { key: 'practice.analyze', count: 0 };
  return { key: 'practice.game', count: 0 };
}
