/**
 * log.js — Append-only session log state for LogView panels.
 *
 * Newest entries first, capped at 60 lines — the same behaviour the legacy
 * DOM `log()` helper had, as React state instead of direct DOM mutation.
 */

import { useCallback, useState } from 'react';

let logSeq = 0;

export function useLog() {
  const [lines, setLines] = useState([]);

  const log = useCallback((text, tone = 'info') => {
    const entry = {
      id: ++logSeq,
      time: new Date().toLocaleTimeString(),
      text: String(text),
      tone,
    };
    setLines(previous => [entry, ...previous].slice(0, 60));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  return { lines, log, clear };
}
