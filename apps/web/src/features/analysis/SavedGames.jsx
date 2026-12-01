/**
 * SavedGames.jsx — The player's saved-game library.
 *
 * Every finished bot game is stored in the profile with its PGN. From here a
 * game can be sent to the analyzer, downloaded as PGN or deleted. After an
 * analysis the accuracy is kept on the game and shown as a chip.
 */

import { useState } from 'react';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { DangerButton, GhostButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { OutcomeBadge } from '../../shared/ui/lists.jsx';
import { Tag } from '../../shared/ui/feedback.jsx';

const TONES = { win: 'success', loss: 'danger', draw: 'muted' };
const LETTERS = { win: 'W', loss: 'L', draw: 'D' };

export default function SavedGames({ games, onAnalyze, onDownload, onDelete, onShare, onUnshare, onCopyLink, limit = 6 }) {
  const { t, formatDate } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [confirmId, setConfirmId] = useState(null);

  const saved = games.filter(game => game.id && game.pgn);
  if (!saved.length) return <p className="text-sm text-muted">{t('analysis.noSavedGames')}</p>;
  const shown = expanded ? saved : saved.slice(0, limit);

  return (
    <div className="flex flex-col">
      {shown.map(game => (
        <div key={game.id} className="flex flex-col gap-2 border-b border-border py-3 first:pt-0 last:border-0">
          <div className="flex items-center gap-3">
            <OutcomeBadge tone={TONES[game.outcome] || 'muted'}>{LETTERS[game.outcome] || 'D'}</OutcomeBadge>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{game.opponent || t('analysis.botFallback')}</p>
              <p className="text-xs text-muted">
                {t('analysis.gameSub', { moves: game.moves, date: formatDate(game.at) })}
                {' · '}
                {t('analysis.asColor', { color: t(game.playerColor === 'b' ? 'play.black' : 'play.white') })}
              </p>
            </div>
            {game.analysis ? (
              <Tag tone="info">{t('analysis.accuracyChip', { value: Math.round(game.analysis.accuracy) })}</Tag>
            ) : (
              <Tag tone="muted">{t('analysis.notAnalyzed')}</Tag>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 pl-9">
            <SecondaryButton size="sm" onClick={() => onAnalyze(game)}>
              {game.analysis ? t('analysis.reanalyzeGame') : t('analysis.analyzeGame')}
            </SecondaryButton>
            {onShare ? (
              game.shareToken ? (
                <>
                  <GhostButton size="sm" onClick={() => onCopyLink(game.shareToken)}>
                    🔗 {t('analysis.copyShareLink')}
                  </GhostButton>
                  <GhostButton size="sm" onClick={() => onUnshare(game)}>
                    {t('analysis.stopSharing')}
                  </GhostButton>
                </>
              ) : (
                <GhostButton size="sm" onClick={() => onShare(game)}>
                  🔗 {t('analysis.share')}
                </GhostButton>
              )
            ) : null}
            <GhostButton size="sm" onClick={() => onDownload(game)}>
              ⬇ {t('analysis.downloadPgn')}
            </GhostButton>
            {confirmId === game.id ? (
              <DangerButton
                size="sm"
                onClick={() => {
                  setConfirmId(null);
                  onDelete(game);
                }}
                onBlur={() => setConfirmId(null)}
                autoFocus
              >
                {t('analysis.confirmDelete')}
              </DangerButton>
            ) : (
              <GhostButton size="sm" onClick={() => setConfirmId(game.id)}>
                {t('analysis.deleteGame')}
              </GhostButton>
            )}
          </div>
        </div>
      ))}
      {saved.length > limit && (
        <div className="pt-3">
          <GhostButton size="sm" onClick={() => setExpanded(value => !value)}>
            {expanded ? t('analysis.showLess') : t('analysis.showAll', { count: saved.length })}
          </GhostButton>
        </div>
      )}
    </div>
  );
}
