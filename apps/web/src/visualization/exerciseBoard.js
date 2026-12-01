/**
 * exerciseBoard.js — A single-position interactive board used by the academy
 * and the tactics trainer. Wraps the real ChessGame + BoardVisualizer, so the
 * same rules that govern a full game govern every exercise.
 *
 * Framework-free: React mounts it through `useExerciseBoard` and talks to it
 * through this small imperative API (lock/unlock/reset/highlight).
 */

import { ChessGame } from '../chess/game.js';
import { BoardVisualizer } from './boardVisualizer.js';
import { moveToUci, findMoveByUci, parseUci } from '../chess/notation.js';
import { indexToSquare } from '../chess/board.js';

export class ExerciseBoard {
  constructor(container, { fen, flipped = null, mode = 'move', onMove = null, onSquare = null, strings = null } = {}) {
    this.container = container;
    this.game = new ChessGame(fen);
    this.mode = mode;
    this.onMove = onMove;
    this.onSquare = onSquare;
    this.locked = false;
    this.preferredPromotion = 'q';

    this.visualizer = new BoardVisualizer(
      container,
      this.game,
      {
        onSquareClick: index => this.handleSquare(index),
        onDropMove: (from, to) => this.handleDrop(from, to),
      },
      strings ? { strings } : {},
    );
    // Read-only ('square') boards never lift pieces: a drag that cannot end in a move only confuses.
    this.visualizer.dragEnabled = mode !== 'square';
    const orientation = flipped == null ? this.game.state.turn === 'b' : flipped;
    this.visualizer.setFlipped(orientation);
    this.visualizer.render();
  }

  handleSquare(index) {
    if (this.locked) return;
    if (this.mode === 'square') {
      this.onSquare?.(index, indexToSquare(index));
      return;
    }
    if (this.game.isGameOver) return;
    const piece = this.game.pieceAt(index);

    if (this.visualizer.selected === index) {
      this.visualizer.clearSelection();
      return;
    }

    if (this.visualizer.selected != null) {
      const move = this.visualizer.legalTargets.get(index);
      if (move) {
        this.playMove({ ...move, promotion: move.promotion ? this.preferredPromotion : undefined });
        return;
      }
    }

    if (piece && piece.color === this.game.state.turn) {
      this.visualizer.highlightSelection(index, this.game.movesFrom(index));
    } else {
      this.visualizer.clearSelection();
    }
  }

  handleDrop(from, to) {
    if (this.locked || this.mode === 'square') return;
    const move = this.visualizer.legalTargets.get(to);
    if (!move || move.from !== from) return;
    this.playMove({ ...move, promotion: move.promotion ? this.preferredPromotion : undefined });
  }

  playMove(move) {
    const result = this.game.makeMove(move);
    if (!result.ok) {
      this.visualizer.clearSelection();
      return;
    }
    this.visualizer.setLastMove(move);
    this.visualizer.clearSelection();
    this.onMove?.({
      move,
      san: result.san,
      uci: moveToUci(move),
      game: this.game,
    });
  }

  /** Apply a forced opponent reply (tactics lines). Returns SAN or null. */
  applyUci(uci) {
    const move = findMoveByUci(this.game.state, uci, this.game.legalMoves);
    if (!move) return null;
    const result = this.game.makeMove(move);
    if (!result.ok) return null;
    this.visualizer.setLastMove(move);
    this.visualizer.clearSelection();
    this.visualizer.render();
    return result.san;
  }

  reset(fen = this.game.startFen) {
    this.game.loadFen(fen);
    this.visualizer.selected = null;
    this.visualizer.legalTargets = new Map();
    this.visualizer.lastMove = null;
    this.visualizer.checkSquare = null;
    this.visualizer.setFlipped(this.game.state.turn === 'b');
    this.visualizer.render();
    this.locked = false;
    this.visualizer.dragEnabled = this.mode !== 'square';
    this.visualizer.setDisabled(false);
  }

  lock() {
    this.locked = true;
    this.visualizer.dragEnabled = false;
    this.visualizer.setDisabled(true);
    this.visualizer.clearSelection();
  }

  unlock() {
    this.locked = false;
    this.visualizer.dragEnabled = this.mode !== 'square';
    this.visualizer.setDisabled(false);
  }

  highlightSquare(square, tone = 'success') {
    this.clearHighlights();
    const index = squareIndex(square);
    const node = this.visualizer.squares[index];
    if (node) node.classList.add(`exercise-${tone}`);
  }

  highlightIndex(index, tone = 'success') {
    const node = this.visualizer.squares[index];
    if (node) node.classList.add(`exercise-${tone}`);
  }

  clearHighlights() {
    for (const node of this.visualizer.squares) {
      node.classList.remove('exercise-success', 'exercise-error', 'exercise-hint');
    }
  }

  showSolutionArrow(uci, tone = 'hint') {
    const parsed = parseUci(uci);
    if (!parsed) return;
    this.visualizer.setCandidates([{
      move: { from: parsed.from, to: parsed.to, promotion: parsed.promotion },
      value: tone === 'hint' ? 1 : -1,
    }]);
  }

  render() {
    this.visualizer.render();
  }

  setStrings(strings) {
    this.visualizer.setStrings(strings);
  }
}

function squareIndex(square) {
  const files = 'abcdefgh';
  const file = files.indexOf(square[0]);
  const rank = 8 - Number(square[1]);
  return rank * 8 + file;
}
