/**
 * game.js — Game controller used by every board UI.
 *
 * Keeps history, handles undo/redo/restart, loads FEN/PGN, exposes an event
 * API the UI and the AI agents hook into. Deliberately framework-free: DOM
 * rendering lives in /ui and /visualization.
 */

import { START_FEN, parseFen, toFen, indexToSquare } from './board.js';
import { getLegalMoves, getGameStatus, applyMoveToState, isInCheck, positionKey } from './rules.js';
import {
  moveToSan as sanWithSuffix,
  parsePgn,
  buildPgn,
  validateFen,
  findMoveByUci,
} from './notation.js';

function shallowCopy(state) {
  return {
    board: state.board.map(p => p ? { ...p } : null),
    turn: state.turn,
    castling: state.castling,
    epSquare: state.epSquare,
    halfmove: state.halfmove,
    fullmove: state.fullmove,
  };
}

export class ChessGame {
  constructor(fen = START_FEN) {
    this.listeners = { move: [], status: [], load: [] };
    this.reset(fen);
  }

  /**
   * Start a new game. Event listeners are intentionally preserved: panels bind
   * once and restart the game many times. Use clearListeners() when a panel is
   * destroyed and the new panel will bind its own listeners.
   */
  reset(fen = START_FEN) {
    const check = validateFen(fen);
    if (!check.valid) {
      throw new Error('Invalid FEN: ' + check.errors.join('; '));
    }
    const pos = parseFen(fen);
    this.startFen = fen;
    this.state = {
      board: pos.board,
      turn: pos.turn,
      castling: pos.castling,
      epSquare: pos.epSquare,
      halfmove: pos.halfmove,
      fullmove: pos.fullmove,
    };
    // History entries keep everything needed to undo a move.
    this.history = [];       // { move, san, prevState, prevKey }
    this.positionKeys = [positionKey(this.state)]; // includes the initial position
    this.redoStack = [];
    return this;
  }

  /** Load an arbitrary legal position (analysis, puzzles, lesson boards). */
  loadFen(fen) {
    this.reset(fen);
    this.emit('load', { fen: this.toFen() });
    this.emit('status', this.status);
    return this;
  }

  /** Subscribe to an event; returns an unsubscribe function. */
  on(event, callback) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
    return () => {
      const i = this.listeners[event].indexOf(callback);
      if (i >= 0) this.listeners[event].splice(i, 1);
    };
  }

  /** Drop ALL listeners — used when a panel is re-rendered. */
  clearListeners() {
    this.listeners = { move: [], status: [], load: [] };
  }

  emit(event, payload) {
    (this.listeners[event] || []).forEach(cb => cb(payload));
  }

  get legalMoves() {
    return getLegalMoves(this.state);
  }

  get isGameOver() {
    return this.status.over;
  }

  get status() {
    return getGameStatus(this.state, this.positionKeys);
  }

  /** Moves that start from `fromIndex` (for UI highlighting). */
  movesFrom(fromIndex) {
    return this.legalMoves.filter(m => m.from === fromIndex);
  }

  /**
   * Try to apply a move. Returns { ok, reason?, san? }.
   * Illegal moves are rejected — the UI never applies them.
   */
  makeMove(move) {
    if (this.status.over) return { ok: false, reason: 'Game is over' };

    const legalMoves = getLegalMoves(this.state);
    const legal = legalMoves.find(m =>
      m.from === move.from && m.to === move.to &&
      (m.promotion || 'q') === (move.promotion || 'q')
    );
    if (!legal) return { ok: false, reason: 'Illegal move' };

    const san = sanWithSuffix(legal, this.state, legalMoves);
    const result = this._applyCanonicalMove(legal, san);
    this.redoStack = [];
    this.emit('move', result);
    this.emit('status', this.status);
    return { ok: true, san };
  }

  /** Shared by makeMove and PGN replay; does not emit. */
  _applyCanonicalMove(move, san = null) {
    const prevState = shallowCopy(this.state);
    const prevKey = positionKey(this.state);
    const resolvedSan = san || sanWithSuffix(move, this.state);

    applyMoveToState(this.state, move);
    const key = positionKey(this.state);
    this.positionKeys.push(key);
    this.history.push({ move, san: resolvedSan, prevState, prevKey });
    return { move, san: resolvedSan };
  }

  /** Import a PGN into this game (replaces the current game). */
  loadPgn(pgn, options = {}) {
    const parsed = parsePgn(pgn, options);
    this.reset(parsed.startFen);
    for (const entry of parsed.moves) {
      const legal = getLegalMoves(this.state);
      const move = findMoveByUci(this.state, entry.uci, legal);
      if (!move) throw new Error(`PGN replay failed at ${entry.san}`);
      this._applyCanonicalMove(move, entry.san);
    }
    this.redoStack = [];
    this.emit('load', { pgn: true, moves: this.history.length });
    this.emit('status', this.status);
    return { moves: this.history.length, headers: parsed.headers, result: parsed.result };
  }

  /** Export the game as PGN. */
  toPgn(headers = {}) {
    const status = this.status;
    let result = headers.Result;
    if (!result) {
      if (status.result === 'checkmate') result = status.winner === 'w' ? '1-0' : '0-1';
      else if (status.over) result = '1/2-1/2';
      else result = '*';
    }
    return buildPgn({
      headers,
      sans: this.history.map(h => h.san),
      result,
    });
  }

  /** Current position as FEN. */
  toFen() {
    return toFen(this.state);
  }

  /** Undo the last move. */
  undo() {
    const last = this.history.pop();
    if (!last) return false;
    this.positionKeys.pop();
    this.redoStack.push({ move: last.move, san: last.san });
    this.state = last.prevState;
    this.emit('status', this.status);
    return true;
  }

  /** Redo a move previously undone. */
  redo() {
    const entry = this.redoStack.pop();
    if (!entry) return false;
    const prevState = shallowCopy(this.state);
    const prevKey = positionKey(this.state);
    applyMoveToState(this.state, entry.move);
    this.positionKeys.push(positionKey(this.state));
    this.history.push({ move: entry.move, san: entry.san, prevState, prevKey });
    this.emit('move', { move: entry.move, san: entry.san });
    this.emit('status', this.status);
    return true;
  }

  get canUndo() { return this.history.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }

  /** Square info helpers for rendering and the decision visualizer. */
  pieceAt(index) {
    return this.state.board[index];
  }

  squareName(index) {
    return indexToSquare(index);
  }

  checkSquare() {
    return isInCheck(this.state) ? this.state.turn : null;
  }
}
