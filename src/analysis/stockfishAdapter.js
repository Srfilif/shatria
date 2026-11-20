/**
 * stockfishAdapter.js — Optional real Stockfish integration (UCI over a Worker).
 *
 * Stockfish is NOT bundled with this repository. It is GPLv3 software; if you
 * distribute a build, include its licence and source offer. Place a compatible
 * single-threaded build at:
 *
 *   vendor/stockfish/stockfish.js
 *
 * The adapter reports `available: false` when the file is absent, so the UI can
 * fall back to the bundled local analyser without pretending Stockfish ran.
 */

export class StockfishAdapter {
  constructor({ url = 'vendor/stockfish/stockfish.js', name = 'Stockfish (optional)' } = {}) {
    this.url = url;
    this.name = name;
    this.worker = null;
    this.available = null;
    this.queue = [];
    this.current = null;
    this.timeoutMs = 20000;
  }

  async isAvailable() {
    if (this.available != null) return this.available;
    try {
      if (typeof Worker === 'undefined' || typeof fetch === 'undefined') {
        this.available = false;
        return false;
      }
      const response = await fetch(this.url, { method: 'HEAD' });
      this.available = response.ok;
    } catch {
      this.available = false;
    }
    return this.available;
  }

  async _ensureWorker() {
    if (this.worker) return this.worker;
    if (!(await this.isAvailable())) throw new Error('Stockfish is not installed in vendor/stockfish/');
    this.worker = new Worker(this.url);
    this.worker.addEventListener('message', event => this._onMessage(event.data));
    this.worker.addEventListener('error', err => this._fail(new Error('Stockfish worker error: ' + err.message)));
    this.worker.postMessage('uci');
    return this.worker;
  }

  _onMessage(line) {
    if (typeof line !== 'string') return;
    if (!this.current) return;
    const text = line.trim();
    if (text.startsWith('info') && text.includes('score')) {
      const cp = /score cp (-?\d+)/.exec(text);
      const mate = /score mate (-?\d+)/.exec(text);
      const depth = /depth (\d+)/.exec(text);
      if (cp) this.current.scoreCp = Number(cp[1]);
      if (mate) this.current.mate = Number(mate[1]);
      if (depth) this.current.depth = Number(depth[1]);
    }
    if (text.startsWith('bestmove')) {
      const best = text.split(/\s+/)[1];
      this._finish({ bestmove: best });
    }
  }

  _finish(extra = {}) {
    const current = this.current;
    if (!current) return;
    clearTimeout(current.timer);
    this.current = null;
    current.resolve({
      engine: this.name,
      fen: current.fen,
      bestmove: extra.bestmove || null,
      scoreCp: current.scoreCp ?? 0,
      mate: current.mate ?? null,
      depth: current.depth ?? null,
    });
    this._next();
  }

  _fail(error) {
    const current = this.current;
    if (!current) return;
    clearTimeout(current.timer);
    this.current = null;
    current.reject(error);
    this._next();
  }

  _next() {
    if (this.current || !this.queue.length) return;
    const job = this.queue.shift();
    this.current = job;
    job.timer = setTimeout(() => this._fail(new Error('Stockfish analysis timed out')), this.timeoutMs);
    this.worker.postMessage('position fen ' + job.fen);
    this.worker.postMessage(`go depth ${job.depth}`);
  }

  /**
   * Analyse a FEN. Returns a White-perspective scoreCp as well as the raw UCI
   * score from the side to move.
   */
  async analyze(fen, { depth = 12, timeoutMs = 20000 } = {}) {
    await this._ensureWorker();
    this.timeoutMs = timeoutMs;
    const raw = await new Promise((resolve, reject) => {
      this.queue.push({ fen, depth, resolve, reject });
      this._next();
    });
    const turn = fen.split(/\s+/)[1] || 'w';
    return {
      ...raw,
      evalWhite: turn === 'w' ? raw.scoreCp : -raw.scoreCp,
    };
  }

  terminate() {
    this.worker?.terminate();
    this.worker = null;
    this.current = null;
    this.queue = [];
  }
}
