/**
 * AnalysisReport.jsx — Move-by-move report: eval bar, replayable board,
 * clickable move table, critical moments and recommendations.
 */

import { useEffect } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { useBoardStrings, useExerciseBoard } from '../../shared/hooks/boards.js';

import { StatCard, Panel } from '../../shared/ui/cards.jsx';
import { SecondaryButton } from '../../shared/ui/buttons.jsx';
import { DataTable } from '../../shared/ui/data.jsx';
import { EmptyStateCard, Tag } from '../../shared/ui/feedback.jsx';
import { Grid2, PageHeader, Stack, StatGrid } from '../../shared/ui/layout.jsx';
import { CLASSIFICATIONS, ENGINE_NAME, formatEvaluation, verdictKeyFor } from '../../analysis/analyzer.js';
import { parseUci } from '../../chess/notation.js';

const PILL_TONES = { green: 'success', blue: 'info', yellow: 'warn', orange: 'warn', red: 'danger', muted: 'muted' };

export default function AnalysisReport({ report, selected, onSelect, onReset }) {
  const { lab } = useLab();
  const { t } = useI18n();
  const boardStrings = useBoardStrings();
  const summary = report.summary;
  const move = report.moves[selected];

  const { hostRef, boardRef } = useExerciseBoard({
    fen: move?.fenBefore,
    flipped: false,
    mode: 'square',
    strings: boardStrings,
  });

  useEffect(() => {
    const board = boardRef.current;
    if (!board || !move) return;
    board.visualizer.setFlipped(false);
    const parsed = parseUci(move.uci);
    if (parsed) board.visualizer.setLastMove({ from: parsed.from, to: parsed.to });
    board.visualizer.setCandidates(move.bestMove ? [{ move: move.bestMove, value: 1 }] : []);
    board.lock();
    board.render();
  }, [boardRef, move]);

  const evalCp = Math.max(-1200, Math.min(1200, move?.evalAfterWhite ?? 0));
  const whiteShare = 50 + (evalCp / 1200) * 50;
  const detail = move ? CLASSIFICATIONS[move.classification] : null;

  return (
    <Stack>
      <PageHeader
        title={t('report.title')}
        subtitle={t('report.subtitle', { count: report.moves.length, engine: ENGINE_NAME, depth: report.depth })}
        actions={
          <>
            <SecondaryButton size="sm" onClick={onReset}>
              {t('report.new')}
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => lab.navigate('dashboard')}>
              {t('report.dashboard')}
            </SecondaryButton>
          </>
        }
      />

      <StatGrid>
        <StatCard label={t('report.accuracy')} value={`${summary.accuracy}%`} sub={t(`verdict.${verdictKeyFor(summary.accuracy)}`)} />
        <StatCard label={t('report.whiteAcc')} value={summary.whiteAccuracy != null ? `${summary.whiteAccuracy}%` : '—'} />
        <StatCard label={t('report.blackAcc')} value={summary.blackAccuracy != null ? `${summary.blackAccuracy}%` : '—'} />
        <StatCard label={t('report.avgLoss')} value={`${summary.avgCpLoss} cp`} sub={t('report.avgLossSub')} />
        <StatCard label={t('report.openingAcc')} value={`${summary.openingAccuracy}%`} sub={t('report.openingAccSub')} />
        <StatCard label={t('report.result')} value={report.result || '*'} sub={report.headers?.Event || t('report.pgnGame')} />
      </StatGrid>

      <div className="flex flex-wrap gap-1.5">
        {Object.values(CLASSIFICATIONS).map(cls => (
          <span key={cls.key} className={summary.counts[cls.key] ? '' : 'opacity-40'}>
            <Tag tone={PILL_TONES[cls.color] || 'default'}>
              {cls.icon} {t(`classes.${cls.key}.label`)} · {summary.counts[cls.key] || 0}
            </Tag>
          </span>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Panel
          title={move ? t('report.moveTitle', { n: move.moveNumber, sep: move.color === 'w' ? '.' : '…', san: move.san }) : t('report.position')}
          actions={move ? <Tag tone="muted">{t('report.playedBy', { color: t(move.color === 'w' ? 'play.white' : 'play.black') })}</Tag> : null}
        >
          <div className="flex items-stretch justify-center gap-3">
            <EvalBar share={whiteShare} evalCp={evalCp} />
            <div ref={hostRef} className="flex min-w-0 flex-1 justify-center [&_.board]:w-full [&_.board-container]:w-full" />
          </div>
          {move && detail && (
            <div className="mt-3 rounded-xl border border-border bg-surface p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone={PILL_TONES[detail.color] || 'default'}>
                  {detail.icon} {t(`classes.${detail.key}.label`)}
                </Tag>
                <strong className="text-sm">
                  {t('report.moveTitle', { n: move.moveNumber, sep: move.color === 'w' ? '.' : '…', san: move.san })}
                </strong>
                <span className="font-mono text-xs text-muted">{t('report.cpLoss', { count: move.cpLoss })}</span>
              </div>
              <p className="mt-1 text-xs text-muted">{t(`classes.${detail.key}.description`)}</p>
              {move.bestSan && move.bestSan !== move.san && (
                <p className="mt-1 text-sm">
                  {t('report.bestMove')} <strong>{move.bestSan}</strong>
                </p>
              )}
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <SecondaryButton size="sm" onClick={() => onSelect(Math.max(0, selected - 1))}>
              {t('report.prev')}
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => onSelect(Math.min(report.moves.length - 1, selected + 1))}>
              {t('report.next')}
            </SecondaryButton>
          </div>
        </Panel>

        <Panel title={t('report.table')} subtitle={t('report.tableSub')}>
          <div className="max-h-130 overflow-auto">
            <DataTable
              label={t('report.tableLabel')}
              columns={[
                { key: 'num', label: '#' },
                { key: 'move', label: t('report.colMove') },
                { key: 'eval', label: t('report.colEval') },
                { key: 'loss', label: t('report.colLoss') },
                { key: 'quality', label: t('report.colQuality') },
              ]}
              rows={report.moves.map((entry, index) => {
                const cls = CLASSIFICATIONS[entry.classification];
                return {
                  id: String(index),
                  cells: [
                    <span key="n" className="text-muted">
                      {entry.moveNumber}
                      {entry.color === 'w' ? '.' : '…'}
                    </span>,
                    <span key="m">
                      <strong>{entry.san}</strong>
                      {entry.bestSan && entry.bestSan !== entry.san ? (
                        <span className="text-xs text-muted"> {t('report.bestShort', { san: entry.bestSan })}</span>
                      ) : null}
                    </span>,
                    <span key="e" className="font-mono">
                      {formatEvaluation(entry.evalAfterWhite ?? 0)}
                    </span>,
                    <span
                      key="l"
                      className={`font-mono ${entry.cpLoss > 100 ? 'text-danger' : entry.cpLoss > 40 ? 'text-warning' : 'text-muted'}`}
                    >
                      {entry.cpLoss}
                    </span>,
                    <Tag key="q" tone={PILL_TONES[cls.color] || 'default'}>
                      {cls.icon} {t(`classes.${cls.key}.label`)}
                    </Tag>,
                  ],
                };
              })}
              selectedId={String(selected)}
              onSelect={id => onSelect(Number(id))}
            />
          </div>
        </Panel>
      </div>

      <Grid2>
        <Panel title={t('report.moments')}>
          {summary.keyMoments.length ? (
            <div className="flex flex-col gap-2">
              {summary.keyMoments.map(entry => {
                const cls = CLASSIFICATIONS[entry.classification];
                return (
                  <button
                    key={entry.ply}
                    type="button"
                    onClick={() => onSelect(entry.ply - 1)}
                    className="flex items-center gap-3 rounded-xl border border-border bg-surface p-2.5 text-left transition-colors hover:border-accent"
                  >
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm ${
                        cls.color === 'red' ? 'bg-danger/15' : 'bg-warning/15'
                      }`}
                    >
                      {cls.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold">
                        {t('report.moveTitle', { n: entry.moveNumber, sep: entry.color === 'w' ? '.' : '…', san: entry.san })}
                      </span>
                      <span className="block text-xs text-muted">
                        {t('report.momentSub', { loss: entry.cpLoss, best: entry.bestSan })}
                      </span>
                    </span>
                    <span className="text-xs text-muted">{t('report.plyTag', { ply: entry.ply })}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <EmptyStateCard icon="✨" title={t('report.noMomentsTitle')} text={t('report.noMomentsText')} />
          )}
        </Panel>

        <Panel title={t('report.recs')}>
          <div className="flex flex-col gap-3">
            {summary.recommendations.map((rec, index) => (
              <div key={index} className="rounded-xl border border-border bg-surface p-3">
                <p className="text-sm font-bold">{t(`recs.${rec.kind}.title`)}</p>
                <p className="mt-0.5 text-sm text-muted">{t(`recs.${rec.kind}.reason`, { count: rec.count || 0 })}</p>
                <div className="mt-2">
                  <SecondaryButton
                    size="sm"
                    onClick={() => {
                      if (rec.action === 'tactics') lab.navigate('tactics');
                      else {
                        lab.academyFocusLessonId = rec.lessonId;
                        lab.navigate('academy');
                      }
                    }}
                  >
                    {t(rec.action === 'tactics' ? 'report.recTactics' : 'report.recLesson')}
                  </SecondaryButton>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </Grid2>
    </Stack>
  );
}

function EvalBar({ share, evalCp }) {
  const { t } = useI18n();
  return (
    <div
      className="relative w-5 shrink-0 overflow-hidden rounded-lg border border-border bg-neutral-800"
      title={t('report.evalTitle')}
    >
      <div className="absolute inset-x-0 bottom-0 bg-neutral-100" style={{ height: `${share}%` }} />
      <span className="absolute inset-x-0 top-1 text-center font-mono text-[9px] text-white mix-blend-difference">
        {formatEvaluation(evalCp)}
      </span>
    </div>
  );
}
