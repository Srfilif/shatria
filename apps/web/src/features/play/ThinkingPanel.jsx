/**
 * ThinkingPanel.jsx — "AI Thinking Mode" decision pipeline in React.
 *
 * Shows the bot decision process as a pipeline (Position → Move generation →
 * Evaluation → Selection → Move applied) with an interactive candidate list:
 * clicking an entry explains why that move received its value, using ONLY
 * data the agent actually computed.
 */

import { useState } from 'react';
import { moveToCoordinate } from '../../chess/moves.js';
import { FEATURE_LABELS } from '../../chess/board.js';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Tag } from '../../shared/ui/feedback.jsx';

const STAGES = ['position', 'generate', 'evaluate', 'select', 'apply', 'newstate'];

export default function ThinkingPanel({ decision }) {
  const { t } = useI18n();
  const [selected, setSelected] = useState(0);
  const candidates = decision?.candidates || [];

  if (!decision || !candidates.length) {
    return <p className="text-sm text-muted">{t('thinking.empty')}</p>;
  }

  const values = candidates.map(candidate => candidate.value);
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 0.001);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {STAGES.map(stage => (
            <Tag key={stage} tone={stage === 'newstate' ? 'success' : 'muted'}>
              {t(`thinking.stages.${stage}`)}
            </Tag>
          ))}
        </div>
        <h4 className="mb-2 text-sm font-bold">{t('thinking.candidates')}</h4>
        <div className="flex flex-col gap-2">
          {candidates.map((candidate, index) => {
            const pct = ((candidate.value - min) / (max - min || 1)) * 100;
            return (
              <button
                key={index}
                type="button"
                onClick={() => setSelected(index)}
                className={`flex items-center gap-2.5 rounded-lg border border-border bg-surface px-3 py-2 text-left ${
                  index === selected ? 'border-accent outline-2 outline-accent' : ''
                }`}
              >
                <span className="w-20 shrink-0 font-mono text-sm font-bold">{moveToCoordinate(candidate.move)}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                </span>
                <span className="w-16 shrink-0 text-right font-mono text-xs text-muted">
                  {candidate.value >= 0 ? '+' : ''}
                  {candidate.value.toFixed(2)}
                </span>
              </button>
            );
          })}
        </div>
        {decision.reason ? <p className="mt-2 text-xs text-muted">{decision.reason}</p> : null}
      </div>
      <CandidateDetail candidate={candidates[selected]} baseFeatures={decision.baseFeatures} />
    </div>
  );
}

function CandidateDetail({ candidate, baseFeatures }) {
  const { t } = useI18n();
  if (!candidate) return <p className="text-sm text-muted">{t('thinking.selectCandidate')}</p>;
  return (
    <div>
      <h4 className="text-sm font-bold">
        {t('thinking.detailTitle', {
          move: moveToCoordinate(candidate.move),
          sign: candidate.value >= 0 ? '+' : '',
          value: candidate.value.toFixed(2),
        })}
      </h4>
      <p className="mt-1 mb-2 text-xs text-muted">{t('thinking.detailSub')}</p>
      <div className="overflow-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="border-b border-border px-2 py-1.5 font-semibold">{t('thinking.colFeature')}</th>
              <th className="border-b border-border px-2 py-1.5 font-semibold">{t('thinking.colNow')}</th>
              <th className="border-b border-border px-2 py-1.5 font-semibold">{t('thinking.colAfter')}</th>
              <th className="border-b border-border px-2 py-1.5 font-semibold">Δ</th>
            </tr>
          </thead>
          <tbody>
            {FEATURE_LABELS.map((label, index) => {
              const before = baseFeatures?.[index] ?? 0;
              const after = candidate.features?.[index] ?? 0;
              const delta = after - before;
              return (
                <tr key={index} className="border-b border-border/60 last:border-0">
                  <td className="px-2 py-1">{t(`features.${index}`)}</td>
                  <td className="px-2 py-1 font-mono">{before.toFixed(2)}</td>
                  <td className="px-2 py-1 font-mono">{after.toFixed(2)}</td>
                  <td className={`px-2 py-1 font-mono ${delta >= 0 ? 'text-success' : 'text-danger'}`}>
                    {delta > 0 ? '+' : ''}
                    {delta.toFixed(2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
