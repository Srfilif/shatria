/**
 * NetworkPage.jsx — Interactive network diagram (click any neuron), board →
 * input encoder explorer, and the agent's value evolution over recent moves.
 */

import { useEffect, useReducer, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { useLayerNames, useNetworkVisualizer } from '../../shared/hooks/boards.js';
import { useChart } from '../../shared/hooks/charts.js';
import { useGameListener } from '../../shared/hooks/game.js';
import { MetricCard, Panel } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { VectorStrip } from '../../shared/ui/data.jsx';
import { SelectInput } from '../../shared/ui/fields.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';
import { encodeOneHot, encodePieceValues } from '../../chess/board.js';

export default function NetworkPage() {
  const { lab, game } = useLab();
  const { t, locale } = useI18n();
  const [detail, setDetail] = useState(null);
  const [encoding, setEncoding] = useState('features');
  const [, forceUpdate] = useReducer(value => value + 1, 0);
  const net = lab.agent.network;
  const layerNames = useLayerNames();

  const { hostRef, vizRef } = useNetworkVisualizer(net, info => setDetail(info), { layerNames });

  const paint = () => {
    vizRef.current?.paint(lab.agent.encode(game.state));
    forceUpdate();
  };

  useEffect(() => {
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Locale switch rebuilds captions; repaint activations on top.
  useEffect(() => {
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  useGameListener(game, 'move', paint);

  const evolution = [...game.history.slice(-12).map(entry => lab.agent.network.predict(entry.prevEncoded || lab.agent.encode(entry.prevState))[0])];
  evolution.unshift(lab.agent.network.predict(lab.agent.encode(game.state))[0]);
  evolution.reverse();
  const evoRef = useChart(
    evolution,
    { title: t('network.evoOverlay') },
    { title: t('network.evoTitle'), color: '#7a5cff' },
  );

  return (
    <Stack>
      <PageHeader title={t('network.title')} subtitle={t('network.subtitle')} />

      <Panel title={t('network.archTitle')}>
        <div className="mb-3 flex flex-wrap gap-2">
          <MetricCard label={t('network.architecture')} value={net.sizes.join(' → ')} />
          <MetricCard label={t('network.params')} value={String(net.parameterCount())} />
          <MetricCard label={t('network.weightLayers')} value={String(net.layers.length)} />
          <MetricCard label={t('network.activation')} value={net.activationName} />
        </div>
        <div ref={hostRef} className="nn-canvas-slot" />
        <ButtonGroup className="mt-3">
          <Btn size="sm" onClick={() => paint()}>
            {t('network.forward')}
          </Btn>
          <SecondaryButton size="sm" onClick={() => vizRef.current?.animateFlow()}>
            {t('network.animate')}
          </SecondaryButton>
        </ButtonGroup>
        {detail && <NeuronDetail detail={detail} layerCount={net.layers.length} />}
      </Panel>

      <Panel title={t('network.encoderTitle')}>
        <p className="mb-3 max-w-3xl text-sm text-muted">{t('network.encoderText')}</p>
        <div className="max-w-md">
          <SelectInput
            label={t('network.encoding')}
            options={[
              { value: 'features', label: t('network.encFeatures') },
              { value: 'onehot', label: t('network.encOnehot') },
              { value: 'piecevalues', label: t('network.encPieceValues') },
            ]}
            value={encoding}
            onChange={setEncoding}
          />
        </div>
        <EncodingView encoding={encoding} lab={lab} game={game} />
      </Panel>

      <Panel title={t('network.evoTitle')}>
        <p className="mb-3 max-w-3xl text-sm text-muted">{t('network.evoText')}</p>
        <canvas ref={evoRef} className="chart" />
      </Panel>
    </Stack>
  );
}

function NeuronDetail({ detail, layerCount }) {
  const { t } = useI18n();
  if (detail.layer === 'input') {
    return (
      <div className="mt-3 rounded-xl border border-border bg-surface p-3">
        <h4 className="font-bold">{t('network.inputNeuron', { index: detail.index })}</h4>
        <p className="text-sm">{t(`features.${detail.index}`)}</p>
        <p className="mt-1 text-xs text-muted">{t('network.inputNote')}</p>
      </div>
    );
  }
  const layerDisplay =
    detail.layerIndex === layerCount
      ? t('network.layers.output')
      : t('network.layers.hiddenNumber', { n: detail.layerIndex });
  return (
    <div className="mt-3 rounded-xl border border-border bg-surface p-3">
      <h4 className="font-bold">{t('network.layerNeuron', { layer: layerDisplay, index: detail.index })}</h4>
      <p className="text-sm">
        <b>{t('network.activationValue')} </b>
        {detail.activationValue.toFixed(4)}
      </p>
      <p className="text-sm">
        <b>{t('network.bias')} </b>
        {detail.bias.toFixed(4)}
      </p>
      <p className="text-sm">
        <b>{t('network.activationFn')} </b>
        {detail.activationFunction}
      </p>
      <p className="mt-2 text-sm">{t('network.incomingWeights', { count: detail.weights.length })}</p>
      <VectorStrip values={detail.weights.slice(0, 32)} />
    </div>
  );
}

function EncodingView({ encoding, lab, game }) {
  const { t } = useI18n();
  const state = game.state;

  if (encoding === 'features') {
    const vec = lab.agent.encode(state);
    return (
      <>
        <div className="my-2.5 grid max-w-md grid-cols-5 gap-1 sm:grid-cols-10">
          {vec.map((value, index) => (
            <div key={index} title={t(`features.${index}`)} className="rounded-md border border-border bg-surface px-0.5 py-1 text-center text-[10px]">
              <span className="block text-[8px] text-muted">{index}</span>
              <span className="font-mono">{value.toFixed(2)}</span>
            </div>
          ))}
        </div>
        <VectorStrip values={vec} />
        <p className="text-xs text-muted">{t('network.featuresNote')}</p>
      </>
    );
  }

  if (encoding === 'onehot') {
    const encoded = encodeOneHot(state);
    return (
      <>
        <div className="my-2.5 grid max-w-md grid-cols-8 gap-1">
          {encoded.map((cellVec, sq) => {
            const piece = state.board[sq];
            return (
              <div
                key={sq}
                title={t('network.onehotTitle', {
                  sq,
                  piece: piece ? piece.color + piece.type : t('network.emptyCell'),
                  vec: cellVec.join(', '),
                })}
                className={`rounded-md border border-border bg-surface px-0.5 py-1 text-center text-[10px] ${piece ? 'border-accent' : ''}`}
              >
                <span className="block text-[8px] text-muted">{sq}</span>
                <span className="font-mono">{piece ? `${piece.color}${piece.type}` : '·'}</span>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted">{t('network.onehotNote')}</p>
      </>
    );
  }

  const vals = encodePieceValues(state);
  return (
    <>
      <div className="my-2.5 grid max-w-md grid-cols-8 gap-1">
        {vals.map((value, sq) => (
          <div
            key={sq}
            title={t('network.pieceTitle', { sq, value })}
            className={`rounded-md border border-border bg-surface px-0.5 py-1 text-center text-[10px] ${
              value !== 0 ? (value > 0 ? 'text-warning' : 'text-accent') : ''
            }`}
          >
            <span className="block text-[8px] text-muted">{sq}</span>
            <span className="font-mono">{String(value)}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">{t('network.pieceNote')}</p>
    </>
  );
}
