/**
 * ExperimentsPage.jsx — Preset A/B experiments (ε = 0.9 vs ε = 0.1) plus
 * custom runs. Results persist in localStorage so discoveries compare.
 */

import { useState } from 'react';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { LogView } from '../../shared/ui/data.jsx';
import { NumberInput } from '../../shared/ui/fields.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';
import { useLog } from '../../shared/hooks/log.js';
import { deleteExperiment, loadExperiments, runExperiment, saveExperiment } from '../../training/experiments.js';

export default function ExperimentsPage() {
  const { t, formatDate, formatPercent } = useI18n();
  const { lines, log } = useLog();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(() => t('experiments.idle'));
  const [results, setResults] = useState(() => loadExperiments());
  const [config, setConfig] = useState({
    epsA: 0.9,
    epsB: 0.1,
    learningRate: 0.005,
    discountFactor: 0.9,
    episodes: 80,
    hiddenSize: 24,
    explorationDecay: 0.995,
  });

  const set = key => value => setConfig(previous => ({ ...previous, [key]: value }));

  const runPair = async () => {
    if (running) return;
    setRunning(true);
    const episodes = config.episodes || 60;
    const base = {
      episodes,
      maxMoves: 80,
      learningRate: config.learningRate || 0.005,
      discountFactor: config.discountFactor || 0.9,
      explorationDecay: config.explorationDecay || 0.995,
      hiddenSize: config.hiddenSize || 24,
    };
    const epsValues = [config.epsA || 0.9, config.epsB || 0.1];

    const records = [];
    for (let i = 0; i < 2; i++) {
      setProgress(t('experiments.running', { ab: i === 0 ? 'A' : 'B', eps: epsValues[i] }));
      const result = await runExperiment(
        {
          ...base,
          explorationRate: epsValues[i],
          architecture: `10-${base.hiddenSize}-16-1`,
        },
        snap => {
          setProgress(
            t('experiments.progress', {
              ab: i === 0 ? 'A' : 'B',
              episode: snap.episode,
              episodes,
              winRate: formatPercent(snap.winRate),
            }),
          );
        },
      );
      records.push({
        name: `ε = ${epsValues[i]}`,
        config: { ...base, explorationRate: epsValues[i] },
        result,
        date: new Date().toISOString(),
      });
    }
    setProgress(t('experiments.done'));
    for (const record of records) saveExperiment(record);
    setResults(loadExperiments());
    setRunning(false);
  };

  return (
    <Stack>
      <PageHeader title={t('experiments.title')} subtitle={t('experiments.subtitle')} />

      <Panel title={t('experiments.setup')}>
        <p className="mb-3 max-w-3xl text-sm text-muted">{t('experiments.setupText')}</p>
        <div className="grid gap-x-4 sm:grid-cols-2 xl:grid-cols-4">
          <NumberInput label={t('experiments.epsA')} value={config.epsA} min={0} max={1} step={0.05} onChange={set('epsA')} />
          <NumberInput label={t('experiments.epsB')} value={config.epsB} min={0} max={1} step={0.05} onChange={set('epsB')} />
          <NumberInput label={t('experiments.alpha')} value={config.learningRate} min={0.0001} max={0.2} step={0.0005} onChange={set('learningRate')} />
          <NumberInput label={t('experiments.gamma')} value={config.discountFactor} min={0} max={0.99} step={0.01} onChange={set('discountFactor')} />
          <NumberInput label={t('experiments.episodes')} value={config.episodes} min={10} max={500} step={10} onChange={set('episodes')} />
          <NumberInput label={t('experiments.hidden')} value={config.hiddenSize} min={4} max={64} step={2} onChange={set('hiddenSize')} />
          <NumberInput label={t('experiments.decay')} value={config.explorationDecay} min={0.9} max={1} step={0.001} onChange={set('explorationDecay')} />
        </div>
        <ButtonGroup className="mt-3">
          <Btn onClick={runPair} disabled={running}>
            {running ? t('experiments.runningBtn') : t('experiments.run')}
          </Btn>
          <SecondaryButton
            size="sm"
            disabled={running}
            onClick={() => {
              for (const experiment of loadExperiments()) deleteExperiment(experiment.id);
              setResults(loadExperiments());
              log(t('experiments.clearedLog'), 'warn');
            }}
          >
            {t('experiments.clear')}
          </SecondaryButton>
        </ButtonGroup>
        <p className="mt-2 font-mono text-sm">{progress}</p>
        <div className="mt-2">
          <LogView lines={lines} />
        </div>
      </Panel>

      <Panel title={t('experiments.saved')}>
        {results.length === 0 ? (
          <p className="text-sm text-muted">{t('experiments.empty')}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {results.slice(0, 12).map(experiment => (
              <div key={experiment.id} className="rounded-xl border border-border bg-surface p-3.5">
                <h4 className="text-sm font-bold">{experiment.name}</h4>
                <p className="text-xs text-muted">{formatDate(experiment.date)}</p>
                <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
                  <span>{t('experiments.winRate', { value: formatPercent(experiment.result.winRate, 1) })}</span>
                  <span>{t('experiments.drawRate', { value: formatPercent(experiment.result.drawRate, 1) })}</span>
                  <span>{t('experiments.avgReward', { value: experiment.result.averageReward.toFixed(2) })}</span>
                  <span>{t('experiments.avgMoves', { value: experiment.result.averageMoves.toFixed(1) })}</span>
                  <span>{t('experiments.finalEps', { value: experiment.result.exploration?.toFixed(2) ?? '—' })}</span>
                  <span>{t('experiments.tdLoss', { value: experiment.result.loss?.toFixed(4) ?? '—' })}</span>
                </div>
                <p className="mt-2 text-xs text-muted">
                  {t('experiments.configLine', {
                    lr: experiment.config.learningRate,
                    gamma: experiment.config.discountFactor,
                    decay: experiment.config.explorationDecay,
                    eps: experiment.config.explorationRate,
                  })}
                </p>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </Stack>
  );
}
