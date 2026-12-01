/**
 * boardVisualizer.js — DOM-based chess board renderer.
 *
 * Draws squares and SVG chess pieces, highlights selection / legal moves /
 * last move, and — in AI Thinking Mode — overlays candidate moves with
 * arrows colored by their estimated value.
 *
 * Interaction supports BOTH input styles:
 *   • click-to-select then click-to-move
 *   • drag & drop via Pointer Events (works with mouse and touch)
 *
 * The board can also be flipped to play from Black's perspective: squares
 * keep their board index, but their CSS grid `order` (and coordinate
 * labels) are mirrored.
 */

import { FILES, RANKS, indexToSquare } from '../chess/board.js';
import { createPieceSvg, pieceSvgMarkup } from './pieces.js';

/** Minimum pointer travel (px) before a press counts as a drag, not a click. */
const DRAG_THRESHOLD = 6;

const DEFAULT_STRINGS = {
  board: 'Chess board',
  empty: 'empty',
  white: 'white',
  black: 'black',
  whiteToMove: 'White to move',
  blackToMove: 'Black to move',
  pieces: { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' },
};

function squareLabel(index, piece, strings = DEFAULT_STRINGS) {
  const square = indexToSquare(index);
  if (!piece) return `${square}, ${strings.empty}`;
  const color = piece.color === 'w' ? strings.white : strings.black;
  return `${square}, ${color} ${strings.pieces[piece.type] || piece.type}`;
}

export class BoardVisualizer {
  /**
   * @param {HTMLElement} container element that will host the board grid
   * @param {ChessGame} game
   * @param {object} handlers { onSquareClick(index), onDropMove(from, to) }
   * @param {object} options { strings } — accessible-name overrides (same
   * shape as DEFAULT_STRINGS); the UI passes translated strings here.
   */
  constructor(container, game, handlers = {}, options = {}) {
    this.container = container;
    this.game = game;
    this.handlers = handlers;
    this.strings = { ...DEFAULT_STRINGS, ...(options.strings || {}) };
    if (options.strings?.pieces) this.strings.pieces = { ...DEFAULT_STRINGS.pieces, ...options.strings.pieces };
    this.selected = null;
    this.legalTargets = new Map(); // toIndex -> move
    this.lastMove = null;
    this.candidateOverlays = [];
    this.checkSquare = null;
    this.flipped = false;   // false = White at the bottom
    this.drag = null;       // active drag state (see onPointerDown)
    // Owners turn this off when pieces must not be lifted (locked or read-only boards).
    this.dragEnabled = true;
    this._suppressClick = false;
    this.build();
  }

  /**
   * Flip the board orientation. `true` puts Black at the bottom.
   * Squares keep their board indices — only their display order changes —
   * so selection, highlights and moves need no remapping.
   */
  setFlipped(flipped) {
    if (this.flipped === flipped) { this.render(); return; }
    this.flipped = flipped;
    this.build();
    this.render();
  }

  /** Replace accessible-name strings (locale switch) and relabel in place. */
  setStrings(strings = {}) {
    this.strings = { ...this.strings, ...strings };
    if (strings.pieces) this.strings.pieces = { ...this.strings.pieces, ...strings.pieces };
    this.render();
  }

  /** Display order of a board index (0..63) under the current orientation. */
  displayOrder(index) {
    return this.flipped ? 63 - index : index;
  }

  build() {
    this.container.innerHTML = '';
    this.boardEl = document.createElement('div');
    this.boardEl.className = 'board' + (this.flipped ? ' flipped' : '');
    this.boardEl.setAttribute('role', 'grid');
    this.boardEl.setAttribute('aria-label', this.strings.board);
    this.squares = [];
    if (!Number.isInteger(this.focusIndex)) this.focusIndex = this.flipped ? 7 : 56;

    for (let i = 0; i < 64; i++) {
      const square = document.createElement('div');
      const rank = Math.floor(i / 8);
      const file = i % 8;
      square.className = `square ${(rank + file) % 2 === 0 ? 'light' : 'dark'}`;
      square.dataset.index = i;
      square.setAttribute('role', 'gridcell');
      // Roving tabindex: the board is one tab stop; arrow keys move within it.
      square.setAttribute('tabindex', i === this.focusIndex ? '0' : '-1');
      square.setAttribute('aria-label', squareLabel(i, this.game.pieceAt(i), this.strings));
      // CSS grid respects `order`: mirror the layout when flipped.
      square.style.order = String(this.displayOrder(i));

      // Coordinate labels follow the DISPLAYED edge, not the board index:
      // ranks on the left column, files on the bottom row, in both views.
      const dp = this.displayOrder(i);
      const dRank = Math.floor(dp / 8);
      const dFile = dp % 8;
      if (dFile === 0) {
        const label = document.createElement('span');
        label.className = 'coord coord-rank';
        label.setAttribute('aria-hidden', 'true');
        label.textContent = RANKS[rank];
        square.appendChild(label);
      }
      if (dRank === 7) {
        const label = document.createElement('span');
        label.className = 'coord coord-file';
        label.setAttribute('aria-hidden', 'true');
        label.textContent = FILES[file];
        square.appendChild(label);
      }

      square.addEventListener('click', () => this.onSquareClick(i));
      square.addEventListener('keydown', event => this.onSquareKeydown(event, i));
      square.addEventListener('focus', () => {
        this.focusIndex = i;
        this.squares.forEach((node, index) => {
          node.setAttribute('tabindex', index === i ? '0' : '-1');
        });
      });
      square.addEventListener('pointerdown', e => this.onPointerDown(e, i));
      this.boardEl.appendChild(square);
      this.squares.push(square);
    }
    this.container.appendChild(this.boardEl);

    this.liveEl = document.createElement('div');
    this.liveEl.className = 'sr-only';
    this.liveEl.setAttribute('aria-live', 'polite');
    this.container.appendChild(this.liveEl);
  }

  /** Keyboard: Enter/Space acts on the square; arrows move focus. */
  onSquareKeydown(event, index) {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      this.onSquareClick(index);
      return;
    }
    const arrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    if (!arrows.includes(event.key)) return;
    event.preventDefault();
    const dp = this.displayOrder(index);
    let row = Math.floor(dp / 8);
    let col = dp % 8;
    if (event.key === 'ArrowUp') row = Math.max(0, row - 1);
    if (event.key === 'ArrowDown') row = Math.min(7, row + 1);
    if (event.key === 'ArrowLeft') col = Math.max(0, col - 1);
    if (event.key === 'ArrowRight') col = Math.min(7, col + 1);
    const nextDisplay = row * 8 + col;
    this.focusSquare(this.flipped ? 63 - nextDisplay : nextDisplay);
  }

  focusSquare(index) {
    const square = this.squares[index];
    if (!square) return;
    this.focusIndex = index;
    this.squares.forEach((node, i) => node.setAttribute('tabindex', i === index ? '0' : '-1'));
    square.focus();
  }

  /** Announce board state changes to assistive technology. */
  announce(message) {
    if (this.liveEl) this.liveEl.textContent = message;
  }

  /** Mark the whole board as read-only for keyboard and screen-reader users. */
  setDisabled(disabled) {
    for (const square of this.squares) square.setAttribute('aria-disabled', String(Boolean(disabled)));
  }

  onSquareClick(index) {
    // A drag that ended in a move fires a synthetic click afterwards — skip it.
    if (this._suppressClick) { this._suppressClick = false; return; }
    this.handlers.onSquareClick?.(index);
  }

  // ------------------------------------------------------------------ drag
  onPointerDown(event, index) {
    if (!this.dragEnabled) return;
    if (event.button != null && event.button !== 0) return;
    const piece = this.game.pieceAt(index);
    // Only the side to move can be picked up.
    if (!piece || piece.color !== this.game.state.turn) return;

    event.preventDefault();
    const square = this.squares[index];
    this.drag = {
      from: index,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      started: false,
      ghost: null,
      hoverEl: null,
    };

    try { square.setPointerCapture(event.pointerId); } catch { /* older browsers */ }

    const onMove = ev => this.onPointerMove(ev);
    const onUp = ev => this.onPointerUp(ev);
    const onCancel = () => this.endDrag();
    square.addEventListener('pointermove', onMove);
    square.addEventListener('pointerup', onUp);
    square.addEventListener('pointercancel', onCancel);
    // Remove the temporary listeners once the gesture finishes.
    const cleanup = () => {
      square.removeEventListener('pointermove', onMove);
      square.removeEventListener('pointerup', onUp);
      square.removeEventListener('pointercancel', onCancel);
    };
    this.drag.cleanup = cleanup;
  }

  onPointerMove(event) {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    // First significant movement lifts the piece.
    if (!drag.started && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
      drag.started = true;
      this.createGhost(drag);
      // Selecting on pickup shows the legal targets, like click-to-move.
      this.highlightSelection(drag.from, this.game.movesFrom(drag.from));
    }
    if (!drag.started) return;

    // The ghost follows the pointer.
    drag.ghost.style.left = `${event.clientX}px`;
    drag.ghost.style.top = `${event.clientY}px`;

    // Highlight the square currently under the pointer, if it is a target.
    const el = this.squareFromPoint(event.clientX, event.clientY);
    if (drag.hoverEl && drag.hoverEl !== el) drag.hoverEl.classList.remove('drag-over');
    if (el && this.legalTargets.has(Number(el.dataset.index))) {
      el.classList.add('drag-over');
      drag.hoverEl = el;
    } else {
      drag.hoverEl = null;
    }
  }

  onPointerUp(event) {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag.cleanup?.();

    if (!drag.started) {
      // Tiny movement: let the natural click handler do selection/deselection.
      this.drag = null;
      return;
    }

    // Suppress the click that the browser fires after this pointerup.
    this._suppressClick = true;
    setTimeout(() => { this._suppressClick = false; }, 300);

    const targetEl = this.squareFromPoint(event.clientX, event.clientY);
    const target = targetEl ? Number(targetEl.dataset.index) : null;
    const wasValidTarget = target != null &&
      target !== drag.from && this.legalTargets.has(target);

    this.endDrag();
    this.drag = null;

    if (wasValidTarget) {
      this.handlers.onDropMove?.(drag.from, target);
    } else if (target === drag.from) {
      // Dropped back on its own square: keep it selected.
      this.highlightSelection(drag.from, this.game.movesFrom(drag.from));
    }
  }

  /** Build the floating piece clone that follows the pointer. */
  createGhost(drag) {
    const sourceSquare = this.squares[drag.from];
    const pieceEl = sourceSquare.querySelector('.piece-svg');
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    if (pieceEl) {
      // Clone the full SVG so the ghost looks identical to the piece.
      ghost.innerHTML = pieceEl.outerHTML;
      ghost.style.width = getComputedStyle(pieceEl).width;
    } else {
      ghost.textContent = '?';
    }
    document.body.appendChild(ghost);
    drag.ghost = ghost;
    sourceSquare.classList.add('dragging-source');
  }

  squareFromPoint(x, y) {
    const el = document.elementFromPoint(x, y);
    return el ? el.closest('.square') : null;
  }

  endDrag() {
    const drag = this.drag;
    if (!drag) return;
    drag.cleanup?.();
    drag.ghost?.remove();
    drag.hoverEl?.classList.remove('drag-over');
    this.squares[drag.from]?.classList.remove('dragging-source');
  }

  // ---------------------------------------------------------------- render
  /** Re-render pieces and highlights from the current game state. */
  render() {
    const state = this.game.state;
    const turnLabel = state.turn === 'w' ? this.strings.whiteToMove : this.strings.blackToMove;
    this.boardEl?.setAttribute('aria-label', `${this.strings.board}. ${turnLabel}.`);
    for (let i = 0; i < 64; i++) {
      const square = this.squares[i];
      const piece = state.board[i];
      square.querySelector('.piece-svg')?.closest('.piece')?.remove();
      if (piece) {
        const holder = document.createElement('span');
        holder.className = `piece ${piece.color}`;
        holder.setAttribute('aria-hidden', 'true');
        holder.appendChild(createPieceSvg(piece));
        square.appendChild(holder);
      }
      // The square itself carries the accessible name (the SVG is decorative).
      square.setAttribute('aria-label', squareLabel(i, piece, this.strings));
      square.setAttribute('aria-selected', String(this.selected === i));
      square.classList.toggle('selected', this.selected === i);
      square.classList.toggle('valid-move', this.legalTargets.has(i) && !state.board[i]);
      square.classList.toggle('valid-capture', this.legalTargets.has(i) && !!state.board[i]);
      square.classList.toggle('last-move', this.lastMove &&
        (i === this.lastMove.from || i === this.lastMove.to));
      square.classList.toggle('in-check', this.checkSquare === i);
      // Keep the lifted-piece look across re-renders during an active drag.
      if (this.drag?.started && this.drag.from === i) {
        square.classList.add('dragging-source');
      }
    }
    this.renderOverlays();
  }

  /** Show/hide candidate-move arrows (AI Thinking Mode). */
  setCandidates(candidates) {
    this.candidateOverlays = candidates || [];
    this.renderOverlays();
  }

  renderOverlays() {
    this.boardEl.querySelector('.candidate-layer')?.remove();
    if (!this.candidateOverlays.length) return;

    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    layer.setAttribute('class', 'candidate-layer');
    layer.setAttribute('viewBox', '0 0 80 80');

    // Arrowheads: one marker per colour (markers cannot inherit the line colour everywhere).
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    for (const [id, fill] of [['arrowhead-good', '#3ad98b'], ['arrowhead-bad', '#ff6b6b']]) {
      const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
      marker.setAttribute('id', id);
      marker.setAttribute('viewBox', '0 0 6 6');
      marker.setAttribute('refX', '4');
      marker.setAttribute('refY', '3');
      marker.setAttribute('markerWidth', '3.2');
      marker.setAttribute('markerHeight', '3.2');
      marker.setAttribute('orient', 'auto');
      const tip = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      tip.setAttribute('d', 'M0 0 L6 3 L0 6 Z');
      tip.setAttribute('fill', fill);
      marker.appendChild(tip);
      defs.appendChild(marker);
    }
    layer.appendChild(defs);

    // Map board coordinates to DISPLAY coordinates (flipped when needed).
    const center = index => {
      const file = index % 8;
      const rank = Math.floor(index / 8);
      const dFile = this.flipped ? 7 - file : file;
      const dRank = this.flipped ? 7 - rank : rank;
      return { x: dFile * 10 + 5, y: dRank * 10 + 5 };
    };

    for (const cand of this.candidateOverlays.slice(0, 12)) {
      const from = center(cand.move.from);
      const to = center(cand.move.to);
      // NOTE: SVG presentation attributes cannot use CSS var(); use literals.
      const color = cand.value >= 0 ? '#3ad98b' : '#ff6b6b';
      const opacity = String(Math.min(0.9, 0.35 + Math.abs(cand.value) * 0.55));

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', from.x); line.setAttribute('y1', from.y);
      line.setAttribute('x2', to.x); line.setAttribute('y2', to.y);
      line.setAttribute('stroke', color);
      line.setAttribute('stroke-width', '0.7');
      line.setAttribute('stroke-opacity', opacity);
      line.setAttribute('marker-end', cand.value >= 0 ? 'url(#arrowhead-good)' : 'url(#arrowhead-bad)');
      layer.appendChild(line);

      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', to.x); label.setAttribute('y', to.y - 1);
      label.setAttribute('class', 'candidate-label');
      label.setAttribute('fill', color);
      label.setAttribute('fill-opacity', opacity);
      label.textContent = cand.value.toFixed(2);
      layer.appendChild(label);
    }
    this.boardEl.appendChild(layer);
  }

  highlightSelection(index, moves) {
    this.selected = index;
    this.legalTargets = new Map(moves.map(m => [m.to, m]));
    this.render();
    const count = this.legalTargets.size;
    this.announce(`${squareLabel(index, this.game.pieceAt(index))} selected. ${count} legal move${count === 1 ? '' : 's'}.`);
  }

  clearSelection() {
    this.selected = null;
    this.legalTargets = new Map();
    this.render();
  }

  setLastMove(move) {
    this.lastMove = move;
  }

  setCheck(squareColor) {
    this.checkSquare = null;
    if (!squareColor) return this.render();
    const kingIdx = this.game.state.board.findIndex(
      p => p && p.type === 'k' && p.color === squareColor
    );
    this.checkSquare = kingIdx >= 0 ? kingIdx : null;
    this.render();
  }
}
