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
import SavedGames from '../analysis/SavedGames.jsx';
import useSavedGames from '../analysis/useSavedGames.js';
import { datedFilename, downloadFile } from '../../shared/lib/files.js';
import { getPuzzle } from '../../platform/tactics.js';

export default function HistoryTab() {
  const { lab, profile } = useLab();
  const saved = useSavedGames();
  const { t, locale, formatDate } = useI18n();
  const tactics = profile.state.tactics.history;
  const games = saved.games;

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
          <SavedGames
            games={games}
            limit={8}
            onAnalyze={game => {
              lab.pendingAnalysisPgn = game.pgn;
              lab.pendingAnalysisGameId = game.id;
              lab.navigate('analysis');
            }}
            onDownload={game =>
              downloadFile(datedFilename(`shatria-${game.id}`, 'pgn'), game.pgn, 'application/x-chess-pgn')
            }
            onDelete={saved.remove}
            onShare={saved.share}
            onUnshare={saved.unshare}
            onCopyLink={saved.copy}
          />
        ) : (
          <EmptyStateCard icon="♟" title={t('profile.noGamesTitle')} text={t('profile.noGamesText')} />
        )}
      </Panel>
    </Grid2>
  );
}
