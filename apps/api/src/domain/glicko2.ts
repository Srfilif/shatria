/**
 * glicko2.ts — Glicko-2 rating update (Glickman, 2013).
 *
 * Pure functions, no I/O. A "rating period" here is one game: each finished
 * online game updates both players from their pre-game ratings.
 */

export interface Glicko {
  rating: number;
  rd: number;
  vol: number;
}

export interface Opponent {
  rating: number;
  rd: number;
  /** 1 win, 0.5 draw, 0 loss. */
  score: number;
}

export const DEFAULT_GLICKO: Glicko = { rating: 1500, rd: 350, vol: 0.06 };
/** Below this deviation a rating is considered established. */
export const PROVISIONAL_RD = 110;

const SCALE = 173.7178;
const TAU = 0.5; // how fast volatility may change; 0.3–1.2 is the recommended range
const EPSILON = 0.000001;

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
const expected = (mu: number, muJ: number, phiJ: number) => 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));

export function updateRating(player: Glicko, opponents: Opponent[]): Glicko {
  const mu = (player.rating - 1500) / SCALE;
  const phi = player.rd / SCALE;
  const sigma = player.vol;

  if (!opponents.length) {
    // No games in the period: only the deviation grows.
    const grown = Math.min(Math.sqrt(phi * phi + sigma * sigma), 350 / SCALE);
    return { rating: player.rating, rd: grown * SCALE, vol: sigma };
  }

  const rows = opponents.map(o => {
    const muJ = (o.rating - 1500) / SCALE;
    const phiJ = o.rd / SCALE;
    return { gJ: g(phiJ), e: expected(mu, muJ, phiJ), s: o.score };
  });
  const v = 1 / rows.reduce((sum, r) => sum + r.gJ * r.gJ * r.e * (1 - r.e), 0);
  const delta = v * rows.reduce((sum, r) => sum + r.gJ * (r.s - r.e), 0);

  // New volatility (Illinois algorithm, step 5 of the paper).
  const a = Math.log(sigma * sigma);
  const f = (x: number) => {
    const ex = Math.exp(x);
    const d2 = phi * phi + v + ex;
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * d2 * d2) - (x - a) / (TAU * TAU);
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * TAU) < 0) k += 1;
    B = a - k * TAU;
  }
  let fA = f(A);
  let fB = f(B);
  while (Math.abs(B - A) > EPSILON) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA /= 2;
    }
    B = C;
    fB = fC;
  }
  const newSigma = Math.exp(A / 2);

  const phiStar = Math.sqrt(phi * phi + newSigma * newSigma);
  const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const newMu = mu + newPhi * newPhi * rows.reduce((sum, r) => sum + r.gJ * (r.s - r.e), 0);

  return { rating: newMu * SCALE + 1500, rd: newPhi * SCALE, vol: newSigma };
}

/** Time-control pool: estimated game length = base + 40 × increment (as Lichess does). */
export type Pool = 'bullet' | 'blitz' | 'rapid';

export function poolFor(baseMs: number, incMs: number): Pool {
  const seconds = baseMs / 1000 + (40 * incMs) / 1000;
  if (seconds < 180) return 'bullet';
  if (seconds < 480) return 'blitz';
  return 'rapid';
}
