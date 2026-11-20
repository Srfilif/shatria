/**
 * setup.js — Vitest environment shims for the React UI suite.
 *
 * jsdom has no canvas, no matchMedia and no ResizeObserver. The real panels use
 * all three (charts, responsive shell, network diagram), so we install honest
 * throw-away implementations: they make rendering possible without pretending
 * to verify pixels. Chart/engine logic is covered by the Node suites.
 */

import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

/* ---------------------------------------------------------------- canvas */

const noop = () => {};

const context2dStub = {
  setTransform: noop,
  resetTransform: noop,
  clearRect: noop,
  beginPath: noop,
  closePath: noop,
  moveTo: noop,
  lineTo: noop,
  arc: noop,
  arcTo: noop,
  ellipse: noop,
  rect: noop,
  roundRect: noop,
  fill: noop,
  stroke: noop,
  fillText: noop,
  strokeText: noop,
  save: noop,
  restore: noop,
  translate: noop,
  scale: noop,
  rotate: noop,
  clip: noop,
  setLineDash: noop,
  getLineDash: () => [],
  measureText: () => ({ width: 0 }),
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  createPattern: () => null,
  putImageData: noop,
  getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  drawImage: noop,
  quadraticCurveTo: noop,
  bezierCurveTo: noop,
};

if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = function getContext() {
    return context2dStub;
  };
  HTMLCanvasElement.prototype.toDataURL = function toDataURL() {
    return 'data:image/png;base64,';
  };
}

/* ----------------------------------------------------------- media query */

/**
 * matchMedia that really evaluates the queries the app uses and re-fires
 * `change` when the test changes `window.innerWidth` and dispatches `resize`.
 */
function evaluateQuery(query) {
  const width = window.innerWidth;
  const max = /\(max-width:\s*([\d.]+)px\)/.exec(query);
  const min = /\(min-width:\s*([\d.]+)px\)/.exec(query);
  if (max && width > Number(max[1])) return false;
  if (min && width < Number(min[1])) return false;
  if (query.includes('prefers-reduced-motion')) return false;
  if (query.includes('prefers-color-scheme: light')) return false;
  return true;
}

const mediaQueries = new Set();

class MediaQueryListShim extends EventTarget {
  constructor(query) {
    super();
    this.media = query;
    this.onchange = null;
  }

  get matches() {
    return evaluateQuery(this.media);
  }

  addEventListener(type, listener, options) {
    super.addEventListener(type, listener, options);
  }

  removeEventListener(type, listener, options) {
    super.removeEventListener(type, listener, options);
  }

  addListener(listener) {
    this.addEventListener('change', listener);
  }

  removeListener(listener) {
    this.removeEventListener('change', listener);
  }

  dispatchEvent(event) {
    this.onchange?.(event);
    return super.dispatchEvent(event);
  }
}

window.matchMedia = query => {
  const mql = new MediaQueryListShim(query);
  mediaQueries.add(mql);
  return mql;
};

window.addEventListener('resize', () => {
  for (const mql of mediaQueries) {
    mql.dispatchEvent(new Event('change'));
  }
});

/* -------------------------------------------------- layout / browser APIs */

if (!window.ResizeObserver) {
  window.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

if (!window.requestAnimationFrame) {
  window.requestAnimationFrame = callback => setTimeout(() => callback(Date.now()), 16);
  window.cancelAnimationFrame = id => clearTimeout(id);
}

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = function scrollIntoView() {};
}

if (!window.scrollTo) {
  window.scrollTo = () => {};
}

if (!window.URL.createObjectURL) {
  window.URL.createObjectURL = () => 'blob:chess-ai-lab';
  window.URL.revokeObjectURL = () => {};
}

if (!HTMLAnchorElement.prototype.click) {
  HTMLAnchorElement.prototype.click = function click() {};
}

/* ------------------------------------------------- storage (Node stub fix) */

/**
 * Node ≥ 22 ships a global `localStorage` stub without methods unless
 * `--localstorage-file` is set, and it shadows jsdom's Storage. Install a
 * real in-memory implementation so persistence code runs with true Storage
 * semantics during tests.
 */
class MemoryStorage {
  constructor() {
    this.store = new Map();
  }

  get length() {
    return this.store.size;
  }

  key(index) {
    return [...this.store.keys()][index] ?? null;
  }

  getItem(key) {
    return this.store.has(String(key)) ? this.store.get(String(key)) : null;
  }

  setItem(key, value) {
    this.store.set(String(key), String(value));
  }

  removeItem(key) {
    this.store.delete(String(key));
  }

  clear() {
    this.store.clear();
  }
}

for (const name of ['localStorage', 'sessionStorage']) {
  const current = globalThis[name];
  if (!current || typeof current.getItem !== 'function') {
    const storage = new MemoryStorage();
    try {
      Object.defineProperty(window, name, { value: storage, configurable: true, writable: true });
    } catch {
      /* jsdom already provides a working Storage */
    }
    try {
      globalThis[name] = storage;
    } catch {
      /* non-writable global — window definition wins */
    }
  }
}

/* -------------------------------------------------------------- lifecycle */

afterEach(() => {
  cleanup();
  document.body.classList.remove('nav-open');
  document.documentElement.removeAttribute('data-theme');
});
