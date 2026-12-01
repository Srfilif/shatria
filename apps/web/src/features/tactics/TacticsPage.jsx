/**
 * TacticsPage.jsx — Tactical trainer: overview, daily puzzle, themes, bank.
 *
 * Real puzzles (validated by tests), real engine validation, real rating
 * updates persisted in the learner profile.
 */

import { useEffect, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { localizePuzzle } from '../../shared/i18n/content.js';
import { StatCard, Panel } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Banner, Tag, TagRow } from '../../shared/ui/feedback.jsx';
import { HistoryList, HistoryRow, OutcomeBadge } from '../../shared/ui/lists.jsx';
import { Grid2, PageHeader, Stack, StatGrid } from '../../shared/ui/layout.jsx';
import { PUZZLES, THEMES, PUZZLE_LICENSE, dailyPuzzle, getPuzzle } from '../../platform/tactics.js';
import { dayKey } from '../../platform/profile.js';
import PuzzleSession from './PuzzleSession.jsx';

export default function TacticsPage() {
  const { lab, profile } = useLab();
  const { toast } = useFeedback();
  const { t, locale } = useI18n();
  const trainer = lab.tacticsTrainer;
  const [theme, setTheme] = useState(lab.tacticsTheme || 'all');
  const [activePuzzle, setActivePuzzle] = useState(null);

  useEffect(() => {
    if (!lab.tacticsFocusPuzzleId) return;
    const focus = getPuzzle(lab.tacticsFocusPuzzleId);
    lab.tacticsFocusPuzzleId = null;
    if (focus) setActivePuzzle(focus);
  }, [lab]);

  const startPuzzle = puzzle => {
    if (!puzzle) {
      toast(t('tactics.noMatch'), 'warn');
      return;
    }
    setActivePuzzle(puzzle);
  };

  if (activePuzzle) {
    return (
      <PuzzleSession
        initialPuzzle={activePuzzle}
        theme={theme}
        onBack={() => setActivePuzzle(null)}
      />
    );
  }

  const summary = profile.getSummary();
  const daily = localizePuzzle(dailyPuzzle(dayKey(new Date())), locale);
  const dailySolved = Boolean(profile.state.tactics.solvedIds[daily.id]);
  const failedCount = Object.keys(profile.state.tactics.failed).length;
  const justSolved = lab.tacticsJustSolved;
  lab.tacticsJustSolved = false;

  return (
    <Stack>
      <PageHeader
        title={t('tactics.title')}
        subtitle={t('tactics.subtitle')}
        actions={<Btn onClick={() => startPuzzle(trainer.nextPuzzle({ theme }))}>{t('tactics.start')}</Btn>}
      />

      {justSolved && <Banner tone="success">{t('tactics.justSolved', { rating: summary.tacticsRating })}</Banner>}

      <StatGrid>
        <StatCard label={t('tactics.rating')} value={summary.tacticsRating} sub={t('tactics.ratingSub')} />
        <StatCard label={t('tactics.solved')} value={summary.tacticsSolved} sub={t('tactics.solvedSub', { count: PUZZLES.length })} />
        <StatCard label={t('tactics.streak')} value={summary.tacticStreak} sub={t('tactics.streakSub', { best: profile.state.tactics.bestStreak })} />
        <StatCard label={t('tactics.queue')} value={failedCount} sub={t(failedCount ? 'tactics.queueFull' : 'tactics.queueClear')} />
      </StatGrid>

      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-widest text-muted uppercase">{t('tactics.dailyEyebrow')}</p>
            <h3 className="mt-1 text-xl font-extrabold">{daily.title}</h3>
            <TagRow className="mt-2">
              <Tag tone="theme">{daily.themeLabel}</Tag>
              <Tag tone="rating">{t('tactics.ratingTag', { rating: daily.rating })}</Tag>
              {daily.mateIn ? <Tag tone="danger">{t('tactics.mateIn', { count: daily.mateIn })}</Tag> : <Tag tone="xp">{t('tactics.winMaterial')}</Tag>}
              {dailySolved ? <Tag tone="success">{t('tactics.solvedToday')}</Tag> : <Tag tone="muted">{t('tactics.notSolved')}</Tag>}
            </TagRow>
            <p className="mt-2 max-w-xl text-xs text-muted">{t('tactics.dailyNote')}</p>
          </div>
          <Btn onClick={() => startPuzzle(daily)}>{t(dailySolved ? 'tactics.reviewPuzzle' : 'tactics.solveDaily')}</Btn>
        </div>
      </Panel>

      <Grid2>
        <Panel title={t('tactics.trainTheme')}>
          <div className="flex flex-wrap gap-1.5">
            {THEMES.map(item => (
              <Btn
                key={item.id}
                size="sm"
                variant={theme === item.id ? 'primary' : 'ghost'}
                onClick={() => {
                  setTheme(item.id);
                  lab.tacticsTheme = item.id;
                }}
              >
                {t(`tactics.themes.${item.id}`)}
              </Btn>
            ))}
          </div>
          <ButtonGroup className="mt-3">
            <Btn size="sm" onClick={() => startPuzzle(trainer.nextPuzzle({ theme }))}>
              {t('tactics.nextPuzzle')}
            </Btn>
            {failedCount > 0 && (
              <SecondaryButton size="sm" onClick={() => startPuzzle(trainer.nextPuzzle({ theme, reviewFailed: true }))}>
                {t('tactics.reviewFailed', { count: failedCount })}
              </SecondaryButton>
            )}
          </ButtonGroup>
          <p className="mt-2 text-xs text-muted">{t('tactics.themeNote')}</p>
        </Panel>

        <Panel title={t('tactics.attempts')}>
          <AttemptHistory />
        </Panel>
      </Grid2>

      <Panel title={t('tactics.bank')} subtitle={t('tactics.bankSub', { count: PUZZLES.length, license: PUZZLE_LICENSE, themes: THEMES.length - 1 })}>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {PUZZLES.map(raw => {
            const puzzle = localizePuzzle(raw, locale);
            const solved = Boolean(profile.state.tactics.solvedIds[puzzle.id]);
            const failed = Boolean(profile.state.tactics.failed[puzzle.id]);
            return (
              <button
                key={puzzle.id}
                type="button"
                onClick={() => startPuzzle(raw)}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 text-left transition-colors hover:border-accent"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-secondary text-lg" aria-hidden="true">
                  {solved ? '✓' : failed ? '↻' : '◎'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{puzzle.title}</span>
                  <span className="block text-xs text-muted">
                    {puzzle.themeLabel} · {puzzle.rating}
                  </span>
                  <span className="mt-1 block">
                    {solved ? <Tag tone="success">{t('tactics.stateSolved')}</Tag> : failed ? <Tag tone="warn">{t('tactics.stateRetry')}</Tag> : <Tag tone="muted">{t('tactics.stateNew')}</Tag>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </Panel>
    </Stack>
  );
}

function AttemptHistory() {
  const { profile } = useLab();
  const { t, locale } = useI18n();
  const history = profile.state.tactics.history.slice(0, 6);
  if (!history.length) {
    return <p className="text-sm text-muted">{t('tactics.noAttempts')}</p>;
  }
  return (
    <HistoryList>
      {history.map(entry => {
        const raw = getPuzzle(entry.puzzleId);
        const puzzle = raw ? localizePuzzle(raw, locale) : null;
        return (
          <HistoryRow
            key={`${entry.puzzleId}-${entry.at}`}
            icon={<OutcomeBadge tone={entry.solved ? 'success' : 'danger'}>{entry.solved ? '✓' : '✕'}</OutcomeBadge>}
            title={puzzle ? puzzle.title : entry.puzzleId}
            sub={t(entry.solved ? 'tactics.attemptSolved' : 'tactics.attemptFailed', {
              rating: entry.rating,
              hints: entry.hintsUsed ? t('tactics.attemptHints', { count: entry.hintsUsed }) : '',
            })}
            meta={
              <span className="font-mono text-xs text-muted">
                {entry.ratingAfter > entry.ratingBefore ? '+' : ''}
                {entry.ratingAfter - entry.ratingBefore}
              </span>
            }
          />
        );
      })}
    </HistoryList>
  );
}
