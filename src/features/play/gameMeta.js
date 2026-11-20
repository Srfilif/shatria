/**
 * gameMeta.js — Pure game metadata: opponent display names and PGN headers.
 *
 * Kept outside the hook so the naming/export rules are readable and testable
 * without mounting anything.
 */

import { BOT_LEVELS } from '../../ai/botLevels.js';

export function opponentName(botKind) {
  const level = BOT_LEVELS.find(item => item.id === botKind);
  return level ? level.name : `Lab agent (${botKind})`;
}

/** Translated display name for session UI (logs, picker echoes). */
export function displayOpponentName(botKind, t) {
  const level = BOT_LEVELS.find(item => item.id === botKind);
  if (level) return t(`bots.${level.id}.name`);
  const key = `play.agents.${botKind}`;
  const label = t(key);
  return label === key ? t('play.labAgentName', { kind: botKind }) : label;
}

export function gameHeaders({ lab, game }) {
  const playerName = lab.profile.state.user.name || 'Learner';
  const opponent = opponentName(lab.settings.botKind);
  return {
    Event: 'Chess AI Lab training game',
    Site: 'Chess AI Lab (browser)',
    White: lab.settings.playerColor === 'w' ? playerName : opponent,
    Black: lab.settings.playerColor === 'b' ? playerName : opponent,
    Mode: lab.settings.chessMode === 'pvb' ? 'Player vs Bot' : 'Player vs Player',
  };
}

export function initialFlipped(settings) {
  const autoFlip = settings.chessMode === 'pvb' && settings.playerColor === 'b';
  return Boolean(settings.boardFlipped) || autoFlip;
}
