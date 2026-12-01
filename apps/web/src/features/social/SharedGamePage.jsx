/**
 * SharedGamePage.jsx — Read-only analysed game at /g/:token.
 *
 * The server only hands out the PGN; the analysis runs in the viewer's browser
 * with the same local engine used everywhere else, so sharing costs the
 * server nothing and the report is always consistent.
 */

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import BrandMark from '../../app/layout/BrandMark.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { analyzeGame } from '../../analysis/analyzer.js';
import { LinkButton } from '../../shared/ui/buttons.jsx';
import { EmptyStateCard, LoadingState, Progress, Tag } from '../../shared/ui/feedback.jsx';
import AnalysisReport from '../analysis/AnalysisReport.jsx';

const OUTCOME_KEY = { win: 'social.sharedWin', loss: 'social.sharedLoss', draw: 'social.sharedDraw' };

export default function SharedGamePage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { t, formatDate } = useI18n();
  const [state, setState] = useState({ status: 'loading', game: null });
  const [report, setReport] = useState(null);
  const [selected, setSelected] = useState(0);
  const [progress, setProgress] = useState({ done: 0, total: 0 });

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading', game: null });
    setReport(null);
    api
      .sharedGame(token)
      .then(async ({ game }) => {
        if (cancelled) return;
        setState({ status: 'analysing', game });
        const result = await analyzeGame(game.pgn, {
          depth: 2,
          maxPlies: 240,
          onProgress: ({ done, total }) => !cancelled && setProgress({ done, total }),
        });
        if (cancelled) return;
        setReport(result);
        setSelected(Math.max(0, result.moves.length - 1));
        setState({ status: 'ready', game });
      })
      .catch(err => !cancelled && setState({ status: err.status === 404 ? 'missing' : 'error', game: null }));
    return () => { cancelled = true; };
  }, [token]);

  const game = state.game;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2.5" aria-label="Shatria">
          <BrandMark className="h-10 w-10" />
          <span className="font-display text-xl font-bold tracking-tight">shatria</span>
        </Link>
        <LinkButton to="/login" variant="secondary" size="sm">{t('social.createYours')}</LinkButton>
      </header>

      {state.status === 'loading' && <LoadingState label={t('social.loadingGame')} />}

      {(state.status === 'missing' || state.status === 'error') && (
        <EmptyStateCard
          icon="🔗"
          title={t(state.status === 'missing' ? 'social.gameMissingTitle' : 'social.gameErrorTitle')}
          text={t(state.status === 'missing' ? 'social.gameMissingText' : 'social.gameErrorText')}
          action={<LinkButton to="/">{t('social.backHome')}</LinkButton>}
        />
      )}

      {game && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-xl" aria-hidden="true">{game.player.avatar}</span>
          <strong>
            {game.player.handle ? (
              <Link to={`/u/${game.player.handle}`} className="hover:text-accent">{game.player.displayName}</Link>
            ) : (
              game.player.displayName
            )}
          </strong>
          <span className="text-muted">
            {t('social.vs', { opponent: game.opponent || 'Bot' })} · {formatDate(game.at)}
          </span>
          <Tag tone={game.outcome === 'win' ? 'success' : game.outcome === 'loss' ? 'danger' : 'muted'}>
            {t(OUTCOME_KEY[game.outcome] || 'social.sharedDraw')}
          </Tag>
        </div>
      )}

      {state.status === 'analysing' && (
        <Progress
          value={progress.total ? progress.done / progress.total : 0}
          label={t('social.analysing', { done: progress.done, total: progress.total })}
        />
      )}

      {report && (
        <AnalysisReport
          report={report}
          selected={selected}
          onSelect={setSelected}
          onReset={() => navigate('/analysis')}
        />
      )}
    </main>
  );
}
