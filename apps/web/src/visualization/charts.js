/**
 * charts.js — Minimal dependency-free canvas line charts.
 *
 * Charts render real metric series; they never invent data. Each chart is a
 * simple <canvas> redrawn when new data arrives.
 */

const CHART_REGISTRY = new Map();

export function createChart(canvas, { title = '', color = '#5fd3ff', fill = true } = {}) {
  const chart = { canvas, title, color, fill };
  CHART_REGISTRY.set(canvas, chart);
  return chart;
}

/** Resize backing store for crisp rendering on HiDPI screens. */
function fitCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(50, rect.width);
  const h = Math.max(30, canvas.clientHeight || 200);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

/**
 * Draw a line series. `values` may be sparse; nulls are skipped.
 */
export function drawChart(canvas, values, opts = {}) {
  const chart = CHART_REGISTRY.get(canvas) || { title: '', color: '#5fd3ff', fill: true };
  const color = opts.color || chart.color;
  const { ctx, w, h } = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);

  const pad = { l: 34, r: 8, t: 16, b: 18 };
  const data = (values || []).filter(v => typeof v === 'number' && isFinite(v));
  ctx.font = '10px monospace';

  if (data.length === 0) {
    ctx.fillStyle = '#8b97a6';
    ctx.fillText('no data yet — start training', pad.l, h / 2);
    return;
  }

  let min = Math.min(...data);
  let max = Math.max(...data);
  if (opts.min != null) min = opts.min;
  if (opts.max != null) max = opts.max;
  if (min === max) { min -= 1; max += 1; }
  const range = max - min || 1;

  const X = i => pad.l + (i / Math.max(1, data.length - 1)) * (w - pad.l - pad.r);
  const Y = v => pad.t + (1 - (v - min) / range) * (h - pad.t - pad.b);

  // Grid + axis labels.
  ctx.strokeStyle = 'rgba(128,140,160,0.15)';
  ctx.fillStyle = '#8b97a6';
  for (let g = 0; g <= 3; g++) {
    const y = pad.t + (g / 3) * (h - pad.t - pad.b);
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    const v = max - (g / 3) * range;
    ctx.fillText(fmt(v), 2, y + 3);
  }

  // The line itself.
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  data.forEach((v, i) => {
    const x = X(i), y = Y(v);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.stroke();

  if (chart.fill !== false) {
    ctx.lineTo(X(data.length - 1), h - pad.b);
    ctx.lineTo(pad.l, h - pad.b);
    ctx.closePath();
    ctx.fillStyle = color + '22';
    ctx.fill();
  }

  if (opts.title || chart.title) {
    ctx.fillStyle = '#c3ccd8';
    ctx.fillText(opts.title || chart.title, pad.l, 10);
  }
}

/** Smoothed moving average — makes noisy reward curves readable. */
export function movingAverage(values, window = 20) {
  const out = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= window) sum -= values[i - window];
    out.push(sum / Math.min(i + 1, window));
  }
  return out;
}

function fmt(v) {
  if (Math.abs(v) >= 100) return v.toFixed(0);
  if (Math.abs(v) >= 1) return v.toFixed(1);
  return v.toFixed(2);
}
