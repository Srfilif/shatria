/**
 * useRoom.js — Live state of an online game.
 *
 * The server owns the game. This hook opens a server-sent-events stream with
 * the full room state (sent on connect and after every change) and exposes the
 * actions. `remaining(color)` gives a clock value corrected by the time since
 * the last message, so clocks tick smoothly between server updates.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api/client.js';

export default function useRoom(code, enabled = true) {
  const [room, setRoom] = useState(null);
  const [error, setError] = useState(null);
  const [connected, setConnected] = useState(false);
  const [, setNow] = useState(0);
  const receivedAt = useRef(0);

  const apply = useCallback(next => {
    receivedAt.current = performance.now();
    setRoom(next);
    setError(null);
  }, []);

  useEffect(() => {
    if (!enabled || !code) return undefined;
    let closed = false;
    api.room(code).then(apply).catch(err => !closed && setError(err));
    const source = new EventSource(`/api/rooms/${encodeURIComponent(code)}/events`, { withCredentials: true });
    source.onopen = () => setConnected(true);
    source.onmessage = event => {
      try {
        apply(JSON.parse(event.data));
      } catch {
        /* ignore a malformed frame */
      }
    };
    source.onerror = () => setConnected(false); // EventSource reconnects by itself
    return () => {
      closed = true;
      source.close();
    };
  }, [code, enabled, apply]);

  // Repaint the clocks while a game is running.
  const running = room?.clocks?.running;
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setNow(value => value + 1), 100);
    return () => clearInterval(timer);
  }, [running]);

  const remaining = useCallback(
    color => {
      if (!room) return 0;
      const base = room.clocks[color];
      if (room.clocks.running !== color) return base;
      return Math.max(0, base - (performance.now() - receivedAt.current));
    },
    [room],
  );

  /** Run an action and adopt the state the server answers with. */
  const act = useCallback(
    async fn => {
      try {
        apply(await fn());
        return true;
      } catch (err) {
        setError(err);
        // The board may have moved on without us: re-read the truth.
        api.room(code).then(apply).catch(() => undefined);
        return false;
      }
    },
    [code, apply],
  );

  return {
    room,
    error,
    connected,
    remaining,
    join: () => act(() => api.joinRoom(code)),
    move: (uci, ply) => act(() => api.roomMove(code, uci, ply)),
    resign: () => act(() => api.resignRoom(code)),
    abort: () => act(() => api.abortRoom(code)),
    offerDraw: () => act(() => api.offerDraw(code)),
    acceptDraw: () => act(() => api.acceptDraw(code)),
    declineDraw: () => act(() => api.declineDraw(code)),
    clearError: () => setError(null),
  };
}

export function formatClock(ms) {
  const total = Math.max(0, ms);
  if (total < 10_000) return `${Math.floor(total / 1000)}.${Math.floor((total % 1000) / 100)}`;
  const seconds = Math.floor(total / 1000);
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
