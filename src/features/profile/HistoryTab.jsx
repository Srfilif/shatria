/**
 * HistoryTab.jsx — Tactics and game history from the persisted profile.
 */

import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { localizePuzzle } from '../../shared/i18n/content.js';
import { Panel } from '../../shared/ui/cards.jsx';
import { EmptyStateCard } from '../../shared/ui/feedback.jsx';
import { Grid2 } from '../../shared/ui/layout.jsx';
import { HistoryList, HistoryRow, OutcomeBadge } from '../../shared/ui/lists.jsx';
import { getPuzzle } from '../../platform/tactics.js';

export default function HistoryTab() {
  const { profile } = useLab();
  const { t, locale, formatDate } = useI18n();
  const tactics = profile.state.tactics.history;
  const games = profile.state.games.history;

  return (
    <Grid2>
      <Panel title={t('profile.tacticsHistory', { count: tactics.length })}>
        {tactics.length ? (
          <HistoryList>
            {tactics.slice(0, 20).map(entry => {
              const raw = getPuzzle(entry.puzzleId);
              const puzzle = raw ? localizePuzzle(raw, locale) : null;
              return (
                <HistoryRow
                  key={`${entry.puzzleId}-${entry.at}`}
                  icon={<OutcomeBadge tone={entry.solved ? 'success' : 'danger'}>{entry.solved ? '✓' : '✕'}</OutcomeBadge>}
                  title={puzzle ? puzzle.title : entry.puzzleId}
                  sub={t('profile.tacticSub', {
                    date: formatDate(entry.at),
                    seconds: Math.round((entry.timeMs || 0) / 1000),
                    hints: entry.hintsUsed ? t('profile.tacticHints', { count: entry.hintsUsed }) : '',
                  })}
                  meta={<span className="font-mono text-xs text-muted">{entry.ratingAfter}</span>}
                />
              );
            })}
          </HistoryList>
        ) : (
          <EmptyStateCard icon="🎯" title={t('profile.noTacticsTitle')} text={t('profile.noTacticsText')} />
        )}
      </Panel>

      <Panel title={t('profile.gamesHistory', { count: games.length })}>
        {games.length ? (
          <HistoryList>
            {games.slice(0, 20).map((game, index) => (
              <HistoryRow
                key={`${game.at}-${index}`}
                icon={
                  <OutcomeBadge tone={game.outcome === 'win' ? 'success' : game.outcome === 'loss' ? 'danger' : 'muted'}>
                    {game.outcome === 'win' ? 'W' : game.outcome === 'loss' ? 'L' : 'D'}
                  </OutcomeBadge>
                }
                title={game.opponent || t('profile.botFallback')}
                sub={t('profile.gameSub', { count: game.moves, date: formatDate(game.at), moves: game.moves, mode: game.mode })}
                meta={<span className="text-xs text-muted">{game.accuracy != null ? `${game.accuracy.toFixed(0)}%` : ''}</span>}
              />
            ))}
          </HistoryList>
        ) : (
          <EmptyStateCard icon="♟" title={t('profile.noGamesTitle')} text={t('profile.noGamesText')} />
        )}
      </Panel>
    </Grid2>
  );
}
