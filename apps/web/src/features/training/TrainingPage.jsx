/**
 * TrainingPage.jsx — Training Center: hyperparameter controls +
 * START/PAUSE/RESUME/STOP/RESET + live metrics, all connected to the REAL
 * trainer (no fake numbers).
 */

import { useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { useInterval } from '../../shared/hooks/timers.js';
import { useLog } from '../../shared/hooks/log.js';
import { MetricCard, Panel } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, FileButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { LogView } from '../../shared/ui/data.jsx';
import { NumberInput, SelectInput, SliderInput } from '../../shared/ui/fields.jsx';
import { Tag } from '../../shared/ui/feedback.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';

export default function TrainingPage() {
  const { lab } = useLab();
  const { t, formatPercent } = useI18n();
  const { lines, log } = useLog();
  const [snapshot, setSnapshot] = useState(() => lab.trainer.snapshot());
  const [status, setStatus] = useState(lab.trainer.status);
  const [epsilon, setEpsilon] = useState(lab.agent.hyperparams.explorationRate);

  const refresh = () => {
    setSnapshot(lab.trainer.snapshot());
    setStatus(lab.trainer.status);
  };

  useInterval(() => {
    if (lab.trainer.isBusy) refresh();
  }, 1000);

  const setHyperparam = (key, value) => {
    lab.hyperparams[key] = value;
    lab.agent.hyperparams[key] = value;
    lab.saveHyperparams();
  };

  const start = () => {
    lab.trainer.config.maxMoves = lab.hyperparams.maxMoves;
    lab.trainer.config.opponent = lab.trainerConfig.opponent;
    if (lab.trainer.status === 'finished') {
      lab.trainer.config.episodes += lab.hyperparams.episodes;
      lab.trainer.status = 'idle';
      log(t('training.continuing', { count: lab.hyperparams.episodes }), 'info');
    } else if (lab.trainer.status === 'idle') {
      lab.trainer.config.episodes = lab.hyperparams.episodes;
      lab.trainer.currentEpisode = 0;
      lab.trainer.metrics.reset();
    }
    lab.trainer.start();
    log(
      t('training.started', { target: lab.trainer.config.episodes, opponent: lab.trainer.config.opponent }),
      'success',
    );
    refresh();
  };

  const busy = status === 'training' || status === 'paused';

  return (
    <Stack>
      <PageHeader
        title={t('training.title')}
        subtitle={t('training.subtitle')}
        actions={<Tag tone="warn">{t('training.realTag')}</Tag>}
      />

      <Panel title={t('training.metrics')}>
        <div className="flex flex-wrap gap-2">
          <MetricCard label={t('training.episode')} value={`${snapshot.episode}/${snapshot.totalEpisodes}`} />
          <MetricCard label={t('training.winRate')} value={formatPercent(snapshot.winRate, 1)} />
          <MetricCard label={t('training.lossRate')} value={formatPercent(snapshot.lossRate, 1)} />
          <MetricCard label={t('training.drawRate')} value={formatPercent(snapshot.drawRate, 1)} />
          <MetricCard label={t('training.avgReward')} value={snapshot.averageReward.toFixed(2)} />
          <MetricCard label={t('training.avgMoves')} value={snapshot.averageMoves.toFixed(1)} />
          <MetricCard label={t('training.exploration')} value={formatPercent(snapshot.exploration, 1)} />
          <MetricCard label={t('training.learningRate')} value={snapshot.learningRate} />
          <MetricCard label={t('training.netLoss')} value={snapshot.networkLoss.toFixed(4)} />
          <MetricCard label={t('training.memory')} value={snapshot.memorySize} />
        </div>
        <ButtonGroup className="mt-3">
          <Btn onClick={start} disabled={busy}>
            {t('training.start')}
          </Btn>
          <SecondaryButton
            disabled={status !== 'training'}
            onClick={() => {
              lab.trainer.pause();
              refresh();
            }}
          >
            {t('training.pause')}
          </SecondaryButton>
          <SecondaryButton
            disabled={status !== 'paused'}
            onClick={() => {
              lab.trainer.resume();
              refresh();
            }}
          >
            {t('training.resume')}
          </SecondaryButton>
          <SecondaryButton
            disabled={status === 'idle' || status === 'finished'}
            onClick={() => {
              lab.trainer.stop();
              refresh();
            }}
          >
            {t('training.stop')}
          </SecondaryButton>
          <SecondaryButton
            onClick={() => {
              lab.rebuildAgent();
              lab.trainer.reset();
              lab.clearModel();
              log(t('training.resetLog'), 'warn');
              refresh();
            }}
          >
            {t('training.reset')}
          </SecondaryButton>
          <SecondaryButton
            size="sm"
            onClick={() => {
              lab.saveModel();
              log(t('training.savedLog'), 'success');
            }}
          >
            {t('training.save')}
          </SecondaryButton>
          <SecondaryButton size="sm" onClick={() => lab.exportModel()}>
            {t('training.export')}
          </SecondaryButton>
          <FileButton
            label={t('training.import')}
            accept="application/json"
            onFile={file => {
              lab
                .importModelFromFile(file)
                .then(sizes => log(t('training.importedLog', { sizes }), 'success'))
                .catch(err => log(err.message, 'error'))
                .finally(refresh);
            }}
          />
        </ButtonGroup>
        <div className="mt-3">
          <LogView lines={lines} maxHeight={140} />
        </div>
      </Panel>

      <Panel title={t('training.params')}>
        <div className="grid gap-x-4 sm:grid-cols-2 xl:grid-cols-4">
          <NumberInput label={t('training.episodes')} value={lab.hyperparams.episodes} min={1} max={20000} step={10} onChange={value => setHyperparam('episodes', value)} />
          <NumberInput label={t('training.alpha')} value={lab.hyperparams.learningRate} min={0.0001} max={0.5} step={0.0005} onChange={value => setHyperparam('learningRate', value)} />
          <NumberInput label={t('training.gamma')} value={lab.hyperparams.discountFactor} min={0} max={0.99} step={0.01} onChange={value => setHyperparam('discountFactor', value)} />
          <NumberInput label={t('training.epsilonStart')} value={lab.hyperparams.explorationRate} min={0} max={1} step={0.05} onChange={value => setHyperparam('explorationRate', value)} />
          <NumberInput label={t('training.epsilonDecay')} value={lab.hyperparams.explorationDecay} min={0.9} max={1} step={0.001} onChange={value => setHyperparam('explorationDecay', value)} />
          <NumberInput label={t('training.epsilonFloor')} value={lab.hyperparams.minExploration} min={0} max={0.5} step={0.01} onChange={value => setHyperparam('minExploration', value)} />
          <NumberInput label={t('training.batch')} value={lab.hyperparams.batchSize} min={1} max={128} step={1} onChange={value => setHyperparam('batchSize', value)} />
          <NumberInput label={t('training.maxMoves')} value={lab.hyperparams.maxMoves} min={20} max={400} step={10} onChange={value => setHyperparam('maxMoves', value)} />
        </div>
        <div className="mt-2 grid gap-x-4 lg:grid-cols-3">
          <SelectInput
            label={t('training.opponent')}
            options={[
              { value: 'self', label: t('training.opponentSelf') },
              { value: 'random', label: t('training.opponentRandom') },
            ]}
            value={lab.trainer?.config.opponent || 'self'}
            onChange={value => {
              lab.trainerConfig.opponent = value;
            }}
          />
          <SelectInput
            label={t('training.architecture')}
            options={[
              { value: '10-24-16-1', label: t('training.archDefault') },
              { value: '10-16-1', label: t('training.archSmall') },
              { value: '10-32-32-1', label: t('training.archLarge') },
            ]}
            value={lab.hyperparams.architecture}
            onChange={value => {
              lab.hyperparams.architecture = value;
              lab.saveHyperparams();
              log(t('training.archLog', { arch: value }), 'warn');
            }}
          />
          <SelectInput
            label={t('training.rewardType')}
            options={[
              { value: 'event', label: t('training.rewardEvent') },
              { value: 'material', label: t('training.rewardMaterial') },
            ]}
            value={lab.agent.rewards.rewardType || 'event'}
            onChange={value => {
              lab.agent.rewards.rewardType = value;
              lab.saveRewards();
            }}
          />
        </div>
      </Panel>

      <Panel title={t('training.exploreTitle')}>
        <p className="mb-3 max-w-3xl text-sm text-muted">{t('training.exploreText')}</p>
        <div className="h-3.5 overflow-hidden rounded-lg border border-border bg-surface">
          <div className="h-full bg-gradient-to-r from-amber-400 to-amber-600 transition-all" style={{ width: `${epsilon * 100}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-xs text-muted">
          <span>{t('training.explorePct', { pct: (epsilon * 100).toFixed(0) })}</span>
          <span>{t('training.exploitPct', { pct: ((1 - epsilon) * 100).toFixed(0) })}</span>
        </div>
        <div className="mt-2 max-w-md">
          <SliderInput
            label={t('training.epsilonSlider')}
            value={epsilon}
            min={0}
            max={1}
            step={0.01}
            onChange={value => {
              lab.agent.hyperparams.explorationRate = value;
              setEpsilon(value);
            }}
            format={value => `${(value * 100).toFixed(0)}%`}
          />
        </div>
      </Panel>
    </Stack>
  );
}
