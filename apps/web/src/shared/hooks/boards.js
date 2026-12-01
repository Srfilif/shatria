/**
 * boards.js — React bridges for the framework-free board visualizers.
 *
 * The engine and its renderers stay DOM-imperative (and unit-tested in
 * isolation); these hooks own the mount/unmount lifecycle and forward events
 * through refs so pages can re-create callbacks freely.
 */

import { useEffect, useMemo, useRef } from 'react';
import { ExerciseBoard } from '../../visualization/exerciseBoard.js';
import { NetworkVisualizer } from '../../visualization/neuralNetworkVisualizer.js';
import { BoardVisualizer } from '../../visualization/boardVisualizer.js';
import { useI18n } from '../i18n/LocaleContext.jsx';

/** Translated accessible-name strings for the board visualizers. */
export function useBoardStrings() {
  const { t, locale } = useI18n();
  return useMemo(
    () => ({
      board: t('board.label'),
      empty: t('board.empty'),
      white: t('board.white'),
      black: t('board.black'),
      whiteToMove: t('board.whiteToMove'),
      blackToMove: t('board.blackToMove'),
      pieces: {
        p: t('board.pieces.pawn'),
        n: t('board.pieces.knight'),
        b: t('board.pieces.bishop'),
        r: t('board.pieces.rook'),
        q: t('board.pieces.queen'),
        k: t('board.pieces.king'),
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale],
  );
}

/** Translated network-diagram layer captions. */
export function useLayerNames() {
  const { t, locale } = useI18n();
  return useMemo(
    () => ({ input: t('network.layers.input'), hidden: t('network.layers.hidden'), output: t('network.layers.output') }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale],
  );
}

/**
 * Mounts the real ExerciseBoard (ChessGame + BoardVisualizer) inside React.
 * The board instance is exposed through a ref so event handlers can lock it,
 * highlight squares or apply forced replies.
 */
export function useExerciseBoard({
  fen, flipped = null, mode = 'move', onMove = null, onSquare = null, resetKey, strings = null,
}) {
  const hostRef = useRef(null);
  const boardRef = useRef(null);
  const handlers = useRef({ onMove, onSquare });
  handlers.current = { onMove, onSquare };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const board = new ExerciseBoard(host, {
      fen,
      flipped,
      mode,
      strings,
      onMove: info => handlers.current.onMove?.(info),
      onSquare: (index, square) => handlers.current.onSquare?.(index, square),
    });
    boardRef.current = board;
    return () => {
      boardRef.current = null;
      host.replaceChildren();
    };
  }, [fen, flipped, mode, resetKey]);

  useEffect(() => {
    if (strings) boardRef.current?.setStrings(strings);
  }, [strings]);

  return { hostRef, boardRef };
}

/**
 * Mounts a real BoardVisualizer for a full game into React.
 * Handlers go through a ref so components can re-create callbacks freely.
 */
export function useBoardVisualizer(game, handlers = {}, { flipped = false, strings = null } = {}) {
  const hostRef = useRef(null);
  const vizRef = useRef(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const viz = new BoardVisualizer(
      host,
      game,
      {
        onSquareClick: index => handlersRef.current.onSquareClick?.(index),
        onDropMove: (from, to) => handlersRef.current.onDropMove?.(from, to),
      },
      strings ? { strings } : {},
    );
    vizRef.current = viz;
    viz.setFlipped(Boolean(flipped));
    return () => {
      vizRef.current = null;
      host.replaceChildren();
    };
    // `flipped` is applied by the effect below; only a new game rebuilds the board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  useEffect(() => {
    vizRef.current?.setFlipped?.(Boolean(flipped));
  }, [flipped]);

  useEffect(() => {
    if (strings) vizRef.current?.setStrings(strings);
  }, [strings]);

  return { hostRef, vizRef };
}

/** Mounts a NetworkVisualizer and keeps it in sync with the current network. */
export function useNetworkVisualizer(network, onNeuronClick, { layerNames = null } = {}) {
  const hostRef = useRef(null);
  const vizRef = useRef(null);
  const clickRef = useRef(onNeuronClick);
  clickRef.current = onNeuronClick;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const viz = new NetworkVisualizer(host, network, info => clickRef.current?.(info), layerNames ? { layerNames } : {});
    vizRef.current = viz;
    return () => {
      vizRef.current = null;
      host.replaceChildren();
    };
  }, [network]);

  useEffect(() => {
    if (layerNames) vizRef.current?.setLayerNames(layerNames);
  }, [layerNames]);

  return { hostRef, vizRef };
}
