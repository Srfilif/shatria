/**
 * game.js — Subscribes to a ChessGame event with automatic cleanup.
 */

import { useEffect, useRef } from 'react';

export function useGameListener(game, event, handler) {
  const saved = useRef(handler);
  saved.current = handler;
  useEffect(() => game.on(event, payload => saved.current?.(payload)), [game, event]);
}
