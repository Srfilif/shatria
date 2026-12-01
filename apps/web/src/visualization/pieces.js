/**
 * pieces.js — Hand-drawn SVG chess piece set.
 *
 * Each piece is a function returning SVG markup drawn on a 45×45 viewBox
 * (the classic Cburnett coordinate space). Pieces are REAL vector art with
 * fills and outlines — not font glyphs — so they look identical on every
 * OS and scale crisply at any board size.
 *
 * Colors are injected via CSS custom properties (--pw white fill,
 * --po white outline, --pb black fill, --pk black stroke) so themes can
 * restyle the pieces without touching this file.
 */

const NS = 'http://www.w3.org/2000/svg';
const VB = '0 0 45 45';

/**
 * Build an <svg> element for a piece.
 * @param {{type:'p'|'n'|'b'|'r'|'q'|'k', color:'w'|'b'}} piece
 * @returns {SVGSVGElement}
 */
export function createPieceSvg(piece) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', VB);
  svg.setAttribute('class', `piece-svg ${piece.color}`);
  svg.setAttribute('aria-label',
    (piece.color === 'w' ? 'white ' : 'black ') + piece.type);
  svg.innerHTML = PATHS[piece.type] || '';
  return svg;
}

/** Raw markup string for the board tooltip / drag ghost reuse. */
export function pieceSvgMarkup(piece) {
  return `<svg viewBox="${VB}" class="piece-svg ${piece.color}">${PATHS[piece.type] || ''}</svg>`;
}

/* -------------------------------------------------------------------------
 * Piece paths (Cburnett-style geometry, GFDL/CC-compatible set used widely
 * in chess UIs). Each group is stroked with the outline color and filled
 * with the piece fill color via CSS classes.
 * ---------------------------------------------------------------------- */

const PATHS = {
  /* PAWN — solid head, flared base */
  p: `<g class="pl">
    <circle cx="22.5" cy="13" r="6.5"/>
    <path d="M 15.5,31 L 29.5,31 L 32,38 L 13,38 Z"/>
    <path d="M 16,25 C 16,21 19,19.5 22.5,19.5 C 26,19.5 29,21 29,25
             C 29,27 28,28.5 26.5,29.5 L 27,31 L 18,31 L 18.5,29.5
             C 17,28.5 16,27 16,25 Z"/>
    <path d="M 13,38 L 32,38 L 33,40.5 L 12,40.5 Z"/>
  </g>`,

  /* KNIGHT — horse head profile with mane and eye */
  n: `<g class="pl">
    <path d="M 22,10 C 32,11 36.5,17.5 38,30 L 38,34 L 14,34
             C 14,30 12,28 10,26 C 8,24 8,21 10.5,20 C 12,19.4 13,20 14,21
             C 15,22 16,22 16.5,21 C 17,20 16,18.5 15,16.5 C 13.5,13.5 15.5,10.8 22,10 Z"/>
    <path d="M 9.5,23.5 C 9,25.5 10.5,27 12,28.5 C 13.5,30 14.5,31.5 14.5,34"/>
    <path d="M 24.5,13.8 C 25.5,14.2 26.5,15 27,16"/>
    <circle class="eye" cx="14.8" cy="15.6" r="0.9"/>
    <path class="mane" d="M 24,11.5 C 28,13 30.5,16 32,20 C 33.2,23 33.6,26 33.8,29.5 L 31,29.5 C 30.6,25.5 29.6,22 28,19 C 26.6,16.4 25.2,14 23.2,12.6 Z"/>
  </g>`,

  /* BISHOP — mitre with cross slit and collar */
  b: `<g class="pl">
    <circle class="ball" cx="22.5" cy="8.2" r="2.6"/>
    <path d="M 22.5,11 C 17.5,14 14.5,18.5 14.5,23 C 14.5,26.5 17,29 22.5,29
             C 28,29 30.5,26.5 30.5,23 C 30.5,18.5 27.5,14 22.5,11 Z"/>
    <path d="M 16.5,29 L 28.5,29 L 30,32.5 L 15,32.5 Z"/>
    <path d="M 14.5,32.5 L 30.5,32.5 L 32,38 L 13,38 Z"/>
    <path d="M 12,38 L 33,38 L 33,40.5 L 12,40.5 Z"/>
    <path class="slit" d="M 22.5,15.5 L 22.5,24 M 19,19 L 26,19"/>
  </g>`,

  /* ROOK — crenellated tower with brick lines */
  r: `<g class="pl">
    <path d="M 12,37 L 33,37 L 33,40 L 12,40 Z"/>
    <path d="M 13,33.5 L 32,33.5 L 33,37 L 12,37 Z"/>
    <path d="M 14,20 L 31,20 L 31,33.5 L 14,33.5 Z"/>
    <path d="M 14,16 L 31,16 L 31,20 L 14,20 Z"/>
    <path d="M 12.5,12 L 17,12 L 17,16 L 12.5,16 Z M 20.2,12 L 24.8,12 L 24.8,16 L 20.2,16 Z
             M 28,12 L 32.5,12 L 32.5,16 L 28,16 Z"/>
    <path class="detail" d="M 15.5,30 L 15.5,32 M 22.5,30 L 22.5,32 M 29.5,30 L 29.5,32
             M 15.5,22.5 L 15.5,31.5 M 29.5,22.5 L 29.5,31.5
             M 15.5,22.5 L 29.5,22.5"/>
  </g>`,

  /* QUEEN — crowned head with orb points */
  q: `<g class="pl">
    <circle class="ball" cx="7" cy="12.5" r="2.2"/>
    <circle class="ball" cx="16" cy="9.5" r="2.2"/>
    <circle class="ball" cx="22.5" cy="8.5" r="2.4"/>
    <circle class="ball" cx="29" cy="9.5" r="2.2"/>
    <circle class="ball" cx="38" cy="12.5" r="2.2"/>
    <path d="M 9,15 C 9,25 13,27.5 22.5,27.5 C 32,27.5 36,25 36,15
             C 33,20 30.5,21 29,17 C 27.5,21 25,22 22.5,18
             C 20,22 17.5,21 16,17 C 14.5,21 12,20 9,15 Z"/>
    <path d="M 17,28 L 28,28 L 29.5,32 L 15.5,32 Z"/>
    <path d="M 14,32 L 31,32 L 32.5,38 L 12.5,38 Z"/>
    <path d="M 11,38 L 34,38 L 34,40.5 L 11,40.5 Z"/>
  </g>`,

  /* KING — cross on top, crowned body */
  k: `<g class="pl">
    <path class="cross" d="M 22.5,6 L 22.5,13 M 19,9.5 L 26,9.5"/>
    <path d="M 22.5,13 C 18,13 14.5,15 13.5,18.5 C 12.5,22 14.5,25 17,26
             C 14.5,27.5 13.5,30 14.5,32.5 C 15.8,35.5 19,37 22.5,37
             C 26,37 29.2,35.5 30.5,32.5 C 31.5,30 30.5,27.5 28,26
             C 30.5,25 32.5,22 31.5,18.5 C 30.5,15 27,13 22.5,13 Z"/>
    <path class="detail" d="M 17,20 C 19,18.5 21,18 22.5,18 C 24,18 26,18.5 28,20"/>
    <path d="M 14,37 L 31,37 L 32.5,40 L 12.5,40 Z"/>
  </g>`,
};
