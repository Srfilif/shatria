/**
 * demos.jsx — The hands-on demos behind each AI lesson.
 *
 * Small, honest visualizations: sliders, 1-D plots and tiny live networks.
 * Demos that touch the real lab (policy probe, replay batch) say so.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { SecondaryButton } from '../../shared/ui/buttons.jsx';
import { SliderInput } from '../../shared/ui/fields.jsx';
import { Tag } from '../../shared/ui/feedback.jsx';
import { SelectInput } from '../../shared/ui/fields.jsx';
import { NeuralNetwork } from '../../ai/neuralNetwork.js';

export function LessonDemo({ demo }) {
  const { t } = useI18n();
  switch (demo?.type) {
    case 'rl-loop':
      return <RlLoopDemo />;
    case 'epsilon-demo':
      return <EpsilonDemo />;
    case 'gradient-demo':
      return <GradientDemo />;
    case 'activation-demo':
      return <ActivationDemo />;
    case 'nn-mini':
      return <NnMiniDemo />;
    case 'reward-demo':
      return <RewardDemo />;
    case 'weights-demo':
      return <WeightsDemo />;
    case 'backprop-demo':
      return <BackpropDemo />;
    case 'policy-demo':
      return <PolicyDemo />;
    default:
      return <p className="mt-3 text-xs text-muted">{t('demos.fallback')}</p>;
  }
}

function DemoBox({ children }) {
  return <div className="mt-3 rounded-lg border border-dashed border-border p-3 text-center">{children}</div>;
}

function RlLoopDemo() {
  const { lab } = useLab();
  const { t } = useI18n();
  const [lines, setLines] = useState([]);
  return (
    <DemoBox>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Tag tone="info">{t('demos.rl.state')}</Tag>
        <Tag tone="info">{t('demos.rl.action')}</Tag>
        <Tag tone="info">{t('demos.rl.reward')}</Tag>
        <Tag tone="info">{t('demos.rl.next')}</Tag>
      </div>
      <div className="mt-2 flex justify-center">
        <SecondaryButton
          size="sm"
          onClick={() => {
            const moves = lab.game.legalMoves;
            if (!moves.length) return;
            const pick = lab.agent.selectMove(lab.game.state, moves, true);
            const reward = (Math.random() < 0.3 ? 1 : 0) + (pick.move.captured ? 2 : 0);
            setLines(previous =>
              [
                `s → a = ${pick.move.san || t('demos.rl.moveFallback')} → r = ${reward >= 0 ? '+' : ''}${reward} → s′`,
                ...previous,
              ].slice(0, 8),
            );
          }}
        >
          {t('demos.rl.step')}
        </SecondaryButton>
      </div>
      {lines.length > 0 && (
        <div className="mx-auto mt-2 max-h-28 overflow-auto rounded-lg border border-border bg-surface p-2 text-left font-mono text-xs">
          {lines.map((line, index) => (
            <div key={index} className="py-px text-accent">
              {line}
            </div>
          ))}
        </div>
      )}
    </DemoBox>
  );
}

function EpsilonDemo() {
  const { t } = useI18n();
  const [epsilon, setEpsilon] = useState(0.5);
  return (
    <DemoBox>
      <div className="mx-auto max-w-sm text-left">
        <SliderInput label={t('demos.epsilon.label')} value={epsilon} min={0} max={1} step={0.05} onChange={setEpsilon} format={value => value.toFixed(2)} />
        <p className="mt-1 text-center font-mono text-sm">
          {t('demos.epsilon.line', {
            e: epsilon.toFixed(2),
            explore: (epsilon * 100).toFixed(0),
            exploit: ((1 - epsilon) * 100).toFixed(0),
          })}
        </p>
      </div>
    </DemoBox>
  );
}

function GradientDemo() {
  const { t } = useI18n();
  const canvasRef = useRef(null);
  const [w, setW] = useState(-2.2);
  const [lr, setLr] = useState(0.15);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 300, 120);
    ctx.strokeStyle = '#5fd3ff';
    ctx.beginPath();
    for (let x = 0; x <= 300; x++) {
      const wx = (x - 150) / 60;
      const y = 110 - Math.min(100, wx * wx * 4);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    const bx = 150 + w * 60;
    const by = 110 - Math.min(100, w * w * 4);
    ctx.fillStyle = '#ffb454';
    ctx.beginPath();
    ctx.arc(bx, by, 6, 0, Math.PI * 2);
    ctx.fill();
  }, [w, lr]);

  return (
    <DemoBox>
      <canvas ref={canvasRef} width={300} height={120} className="demo-canvas mx-auto" />
      <div className="mx-auto mt-2 flex max-w-sm flex-col gap-2">
        <SecondaryButton size="sm" onClick={() => setW(value => value - lr * 2 * value)}>
          {t('demos.gradient.step')}
        </SecondaryButton>
        <SliderInput label={t('demos.gradient.lr')} value={lr} min={0.01} max={0.99} step={0.01} onChange={setLr} format={value => value.toFixed(2)} />
        <p className="font-mono text-xs">
          {t('demos.gradient.info', { w: w.toFixed(3), g: (2 * w).toFixed(3) })}
        </p>
      </div>
    </DemoBox>
  );
}

function ActivationDemo() {
  const { t } = useI18n();
  const canvasRef = useRef(null);
  const [name, setName] = useState('tanh');

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;
    const fn = x => {
      if (name === 'tanh') return Math.tanh(x);
      if (name === 'relu') return Math.max(0, x);
      return 1 / (1 + Math.exp(-x));
    };
    ctx.clearRect(0, 0, 300, 130);
    ctx.strokeStyle = '#3a4454';
    ctx.beginPath();
    ctx.moveTo(0, 65);
    ctx.lineTo(300, 65);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(150, 0);
    ctx.lineTo(150, 130);
    ctx.stroke();
    ctx.strokeStyle = '#5fd3ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let px = 0; px <= 300; px++) {
      const x = (px - 150) / 30;
      const py = 65 - fn(x) * 45;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.lineWidth = 1;
  }, [name]);

  return (
    <DemoBox>
      <div className="mx-auto max-w-60 text-left">
        <SelectInput
          label={t('demos.activation.label')}
          options={[
            { value: 'tanh', label: 'tanh' },
            { value: 'relu', label: 'relu' },
            { value: 'sigmoid', label: 'sigmoid' },
          ]}
          value={name}
          onChange={setName}
        />
      </div>
      <canvas ref={canvasRef} width={300} height={130} className="demo-canvas mx-auto" />
    </DemoBox>
  );
}

function NnMiniDemo() {
  const { t } = useI18n();
  const canvasRef = useRef(null);
  const [output, setOutput] = useState('');

  const train = () => {
    const data = [
      { input: [0, 0], target: [0] },
      { input: [0, 1], target: [1] },
      { input: [1, 0], target: [1] },
      { input: [1, 1], target: [0] },
    ];
    const net = new NeuralNetwork([2, 4, 1]);
    for (let i = 0; i < 200; i++) {
      const sample = data[Math.floor(Math.random() * 4)];
      net.trainStep(sample.input, sample.target, 0.1);
    }
    setOutput(data.map(sample => `${sample.input.join(',')}>${net.predict(sample.input)[0].toFixed(2)}`).join('  '));
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 280, 140);
    const layers = [2, 4, 1];
    const xs = [40, 140, 240];
    const pos = layers.map((n, li) => Array.from({ length: n }, (_, j) => ({ x: xs[li], y: 70 - (n - 1) * 18 + j * 36 })));
    ctx.strokeStyle = '#5fd3ff55';
    for (let li = 0; li < 2; li++) {
      for (const a of pos[li])
        for (const b of pos[li + 1]) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
    }
    ctx.fillStyle = '#ffb454';
    for (const layer of pos)
      for (const p of layer) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
        ctx.fill();
      }
  };

  return (
    <DemoBox>
      <SecondaryButton size="sm" onClick={train}>
        {t('demos.nn.train')}
      </SecondaryButton>
      <canvas ref={canvasRef} width={280} height={140} className="demo-canvas mx-auto" />
      {output && <p className="font-mono text-xs">{output}</p>}
      <p className="mt-1 text-xs text-muted">{t('demos.nn.note')}</p>
    </DemoBox>
  );
}

function RewardDemo() {
  const { t } = useI18n();
  const [value, setValue] = useState(1);
  return (
    <DemoBox>
      <div className="mx-auto max-w-sm text-left">
        <SliderInput label={t('demos.reward.label')} value={value} min={-5} max={20} step={1} onChange={setValue} format={v => `${v >= 0 ? '+' : ''}${v}`} />
        <p className="mt-1 text-center font-mono text-sm">
          {t('demos.reward.line', {
            signed: `${value >= 0 ? '+' : ''}${value}`,
            behavior: t(value > 5 ? 'demos.reward.obsess' : value >= 0 ? 'demos.reward.convenient' : 'demos.reward.ignore'),
          })}
        </p>
        <p className="mt-1 text-center text-xs text-muted">{t('demos.reward.note')}</p>
      </div>
    </DemoBox>
  );
}

function WeightsDemo() {
  const { lab } = useLab();
  const { t } = useI18n();
  const weights = useMemo(() => Array.from({ length: 12 }, () => Math.random() * 2 - 1), []);
  const [loss, setLoss] = useState(null);
  return (
    <DemoBox>
      <p className="text-sm">{t('demos.weights.text')}</p>
      <div className="my-2 flex flex-wrap justify-center gap-1">
        {weights.map((weight, index) => (
          <span
            key={index}
            title={`w = ${weight.toFixed(2)}`}
            className={`rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] ${weight >= 0 ? 'text-warning' : 'text-accent'}`}
          >
            {weight.toFixed(2)}
          </span>
        ))}
      </div>
      <SecondaryButton
        size="sm"
        onClick={() => {
          const batchLoss = lab.agent.learnFromReplay();
          setLoss(batchLoss);
        }}
      >
        {t('demos.weights.train')}
      </SecondaryButton>
      {loss != null && <p className="mt-1 text-xs text-muted">{t('demos.weights.loss', { loss: loss.toFixed(4) })}</p>}
    </DemoBox>
  );
}

function BackpropDemo() {
  const { t } = useI18n();
  const canvasRef = useRef(null);
  const [highlight, setHighlight] = useState(-1);
  const nodes = useMemo(
    () => [
      { x: 40, y: 60 },
      { x: 150, y: 35 },
      { x: 150, y: 85 },
      { x: 260, y: 60 },
    ],
    [],
  );

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 300, 120);
    ctx.strokeStyle = '#5fd3ff88';
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);
    ctx.lineTo(nodes[1].x, nodes[1].y);
    ctx.lineTo(nodes[2].x, nodes[2].y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);
    ctx.lineTo(nodes[2].x, nodes[2].y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(nodes[1].x, nodes[1].y);
    ctx.lineTo(nodes[3].x, nodes[3].y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(nodes[2].x, nodes[2].y);
    ctx.lineTo(nodes[3].x, nodes[3].y);
    ctx.stroke();
    nodes.forEach((node, i) => {
      ctx.fillStyle = i === highlight ? '#ff6b6b' : '#ffb454';
      ctx.beginPath();
      ctx.arc(node.x, node.y, 10, 0, Math.PI * 2);
      ctx.fill();
    });
    if (highlight >= 0) {
      ctx.fillStyle = '#ff6b6b';
      ctx.fillText(t('demos.backprop.flow'), nodes[3].x - 70, nodes[3].y - 18);
    }
  }, [highlight, nodes, t]);

  return (
    <DemoBox>
      <canvas ref={canvasRef} width={300} height={120} className="demo-canvas mx-auto" />
      <div className="mt-1 flex justify-center">
        <SecondaryButton size="sm" onClick={() => setHighlight(value => (value <= 0 ? 3 : value - 1))}>
          {t('demos.backprop.step')}
        </SecondaryButton>
      </div>
    </DemoBox>
  );
}

function PolicyDemo() {
  const { lab } = useLab();
  const { t } = useI18n();
  const [lines, setLines] = useState([]);
  return (
    <DemoBox>
      <p className="text-sm">{t('demos.policy.text')}</p>
      <div className="mt-2 flex justify-center">
        <SecondaryButton
          size="sm"
          onClick={() => {
            const moves = lab.game.legalMoves;
            if (!moves.length) return;
            const pick = lab.agent.selectMove(lab.game.state, moves, false);
            setLines(previous => [
              `π(state) = ${pick.move.san || t('demos.policy.moveFallback')} (V ≈ ${pick.value?.toFixed?.(2) ?? '?'})`,
              ...previous,
            ].slice(0, 6));
          }}
        >
          {t('demos.policy.ask')}
        </SecondaryButton>
      </div>
      {lines.map((line, index) => (
        <p key={index} className="mt-1 font-mono text-xs">
          {line}
        </p>
      ))}
    </DemoBox>
  );
}
