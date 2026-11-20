/**
 * rewardSystem.js — Configurable reward/penalty scheme.
 *
 * Rewards are THE signal that shapes an RL agent's behavior. Every value
 * here is editable in the UI, so students can watch the agent's policy
 * change when, for example, capturing a queen becomes "not worth it".
 *
 * Default values (per the project spec):
 *   Checkmate +100, Win +100, Capture Q +20, R +10, B +6, N +6, P +1,
 *   Check +2, Lose Q −20, R −10, B −6, N −6, P −1, Loss −100.
 */

export const DEFAULT_REWARDS = {
  checkmate: 100,
  win: 100,
  draw: 0,
  lose: -100,
  check: 2,
  captureQueen: 20,
  captureRook: 10,
  captureBishop: 6,
  captureKnight: 6,
  capturePawn: 1,
  loseQueen: -20,
  loseRook: -10,
  loseBishop: -6,
  loseKnight: -6,
  losePawn: -1,
  illegalMove: -5,
  badPositionMove: -1,
  stepPenalty: 0,
  rewardType: 'event', // 'event' = event-based rewards | 'material' = shaped material delta
};

export const REWARD_LABELS = {
  checkmate: 'Checkmate delivered',
  win: 'Win the game',
  draw: 'Draw the game',
  lose: 'Lose the game',
  check: 'Give check',
  captureQueen: 'Capture Queen',
  captureRook: 'Capture Rook',
  captureBishop: 'Capture Bishop',
  captureKnight: 'Capture Knight',
  capturePawn: 'Capture Pawn',
  loseQueen: 'Lose Queen',
  loseRook: 'Lose Rook',
  loseBishop: 'Lose Bishop',
  loseKnight: 'Lose Knight',
  losePawn: 'Lose Pawn',
  illegalMove: 'Illegal move attempt',
  badPositionMove: 'Move that worsens position',
  stepPenalty: 'Per-move step penalty',
  rewardType: 'Reward type (event / material)',
};

/** Map a captured piece type to its reward key. */
export function captureKey(pieceType) {
  switch (pieceType) {
    case 'q': return 'captureQueen';
    case 'r': return 'captureRook';
    case 'b': return 'captureBishop';
    case 'n': return 'captureKnight';
    case 'p': return 'capturePawn';
    default: return null;
  }
}

/** Map a lost piece type to its penalty key. */
export function loseKey(pieceType) {
  switch (pieceType) {
    case 'q': return 'loseQueen';
    case 'r': return 'loseRook';
    case 'b': return 'loseBishop';
    case 'n': return 'loseKnight';
    case 'p': return 'losePawn';
    default: return null;
  }
}

/** Full reward table as an array — used to render the editor UI. */
export function rewardEntries(config) {
  return Object.keys(DEFAULT_REWARDS)
    .filter(key => key !== 'rewardType')
    .map(key => ({
      key,
      label: REWARD_LABELS[key],
      value: config[key] ?? DEFAULT_REWARDS[key],
    }));
}
