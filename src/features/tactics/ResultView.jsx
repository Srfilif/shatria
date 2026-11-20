/**
 * ResultView.jsx — Solved/failed puzzle report: stats, explanation, solution
 * line and next actions.
 */

import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { formatTime } from '../../shared/lib/format.js';
import { Panel } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Tag } from '../../shared/ui/feedback.jsx';

export default function ResultView({ result, onNext, onRetry, onReviewFailed, onBack }) {
  const { lab } = useLab();
  const { t } = useI18n();
  const { puzzle, solved, outcome, elapsed, hintsUsed, mistakes } = result;
  const seconds = Math.max(1, Math.round(elapsed / 1000));

  return (
    <Panel>
      <div className="mx-auto max-w-2xl py-2 text-center">
        <div className="text-5xl" aria-hidden="true">
          {solved ? '🎯' : '🧠'}
        </div>
        <h2 className="mt-2 text-2xl font-extrabold">{t(solved ? 'puzzle.resultSolved' : 'puzzle.resultFailed')}</h2>
        <p className="mt-1 text-sm text-muted">{puzzle.title}</p>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <ResultStat label={t('puzzle.statTime')} value={formatTime(elapsed)} />
          <ResultStat label={t('puzzle.statHints')} value={hintsUsed} />
          <ResultStat label={t('puzzle.statMistakes')} value={mistakes} />
          <div className="rounded-xl border border-border bg-surface p-3">
            <p className={`text-lg font-extrabold ${outcome.delta >= 0 ? 'text-success' : 'text-danger'}`}>
              {outcome.delta >= 0 ? '+' : ''}
              {outcome.delta}
            </p>
            <p className="text-xs text-muted">
              {t('puzzle.ratingLine', { before: outcome.ratingBefore, after: outcome.ratingAfter })}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-border bg-surface p-4 text-left">
          <h3 className="font-bold">{t('puzzle.whyWorks')}</h3>
          <p className="mt-1 text-sm">{puzzle.explanation}</p>
          <p className="mt-2 flex flex-wrap items-center gap-1 text-sm">
            <span className="text-xs text-muted">{t('puzzle.solutionLine')}</span>
            {puzzle.solution.map((uci, index) => (
              <code
                key={index}
                className={`rounded px-1.5 py-0.5 font-mono text-xs ${index % 2 === 0 ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'}`}
              >
                {uci}
              </code>
            ))}
          </p>
        </div>

        {outcome.achievements?.length ? (
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            {outcome.achievements.map(achievement => (
              <Tag key={achievement.id} tone="xp">
                {achievement.icon} {t(`achievements.${achievement.id}.title`)} (+{achievement.xp} XP)
              </Tag>
            ))}
          </div>
        ) : null}

        <ButtonGroup className="mt-5 justify-center">
          <Btn onClick={onNext}>{t('puzzle.next')}</Btn>
          <SecondaryButton onClick={onRetry}>{t('puzzle.retry')}</SecondaryButton>
          {!solved && lab.tacticsTrainer.failedPuzzleCount() > 0 && (
            <SecondaryButton onClick={onReviewFailed}>{t('puzzle.reviewFailed')}</SecondaryButton>
          )}
          <SecondaryButton onClick={onBack}>{t('puzzle.back')}</SecondaryButton>
        </ButtonGroup>

        {solved && <p className="mt-3 text-xs text-muted">{t('puzzle.solvedNote', { seconds })}</p>}
      </div>
    </Panel>
  );
}

function ResultStat({ label, value }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-3">
      <p className="text-lg font-extrabold">{String(value)}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
