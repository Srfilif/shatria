/**
 * StatisticsPage.jsx — Dashboard of REAL training curves.
 *
 * Every chart is fed from the trainer's metric history; before training starts
 * the panels honestly say so.
 */

import { useReducer, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { useChart } from '../../shared/hooks/charts.js';
import { useInterval } from '../../shared/hooks/timers.js';
import { MetricCard, Panel } from '../../shared/ui/cards.jsx';
import { ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';
import { movingAverage } from '../../visualization/charts.js';

export default function StatisticsPage() {
  const { lab } = useLab();
  const { t, formatPercent } = useI18n();
  const [, rerender] = useReducer(value => value + 1, 0);
  const [auto, setAuto] = useState(false);

  useInterval(rerender, auto ? 2000 : null);

  const snapshot = lab.trainer.snapshot();
  const series = snapshot.series;

  const winRate = [];
  let wins = 0;
  lab.trainer.metrics.episodes.forEach((episode, index) => {
    if (episode.result === 'win') wins += 1;
    winRate.push((100 * wins) / (index + 1));
  });

  const evaluations = (lab.game?.history || []).map(entry => {
    const vector = lab.agent.encode(entry.prevState);
    return lab.agent.network.predict(vector)[0];
  });

  return (
    <Stack>
      <PageHeader title={t('stats.title')} subtitle={t('stats.subtitle')} />

      <Panel
        title={t('stats.totals')}
        actions={
          <ButtonGroup>
            <SecondaryButton size="sm" onClick={rerender}>
              {t('stats.refresh')}
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => setAuto(value => !value)}>
              {t(auto ? 'stats.stopAuto' : 'stats.auto')}
            </SecondaryButton>
          </ButtonGroup>
        }
      >
        <div className="flex flex-wrap gap-2">
          <MetricCard label={t('stats.episodes')} value={snapshot.episode} />
          <MetricCard label={t('stats.winRate')} value={formatPercent(snapshot.winRate, 1)} />
          <MetricCard label={t('stats.lossRate')} value={formatPercent(snapshot.lossRate, 1)} />
          <MetricCard label={t('stats.drawRate')} value={formatPercent(snapshot.drawRate, 1)} />
          <MetricCard label={t('stats.avgReward')} value={snapshot.averageReward.toFixed(2)} />
          <MetricCard label={t('stats.avgMoves')} value={snapshot.averageMoves.toFixed(1)} />
          <MetricCard label={t('stats.netLoss')} value={snapshot.networkLoss.toFixed(4)} />
        </div>
      </Panel>

      <div className="grid gap-3 md:grid-cols-2">
        <ChartCard title={t('stats.reward')} color="#5fd3ff" values={series.reward} />
        <ChartCard title={t('stats.avgRewardChart')} color="#3ad98b" values={movingAverage(series.reward || [], 20)} />
        <ChartCard title={t('stats.winRateChart')} color="#3ad98b" values={winRate} />
        <ChartCard title={t('stats.moves')} color="#ffb454" values={series.moves} />
        <ChartCard title={t('stats.epsilon')} color="#7a5cff" values={series.epsilon} options={{ min: 0, max: 1 }} />
        <ChartCard title={t('stats.alpha')} color="#ff6b6b" values={series.learningRate} />
        <ChartCard title={t('stats.loss')} color="#ff6b6b" values={series.loss} />
        <ChartCard title={t('stats.eval')} color="#5fd3ff" values={evaluations} />
      </div>
    </Stack>
  );
}

function ChartCard({ values, options, title, color }) {
  const canvasRef = useChart(values, options, { title, color });
  return (
    <Panel>
      <canvas ref={canvasRef} className="chart" />
    </Panel>
  );
}
