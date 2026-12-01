/**
 * AiLabPage.jsx — Educational laboratory contrasting agent modes on real
 * positions, explaining State → Action → Reward → Next state with a live
 * demo, and showing how reward values shape behavior.
 */

import { useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel, MetricCard } from '../../shared/ui/cards.jsx';
import { Btn } from '../../shared/ui/buttons.jsx';
import { DataTable, VectorStrip } from '../../shared/ui/data.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';
import { RandomAgent } from '../../ai/randomAgent.js';
import { HeuristicAgent } from '../../ai/heuristicAgent.js';
import { MinimaxAgent } from '../../ai/minimaxAgent.js';
import { moveToCoordinate } from '../../chess/moves.js';
import { getLegalMoves } from '../../chess/rules.js';

export default function AiLabPage() {
  const { lab, game } = useLab();
  const { t } = useI18n();
  const [demo, setDemo] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [probes, setProbes] = useState(null);

  const currentState = () => ({
    board: game.state.board,
    turn: game.state.turn,
    castling: game.state.castling,
    epSquare: game.state.epSquare,
    halfmove: game.state.halfmove,
    fullmove: game.state.fullmove,
  });

  const runAgents = () => {
    const state = currentState();
    const moves = getLegalMoves(state);
    if (!moves.length) return;
    const rl = lab.agent;

    const rlPick = rl.selectMove(state, moves, false);
    setDemo({
      vector: rl.encode(state),
      action: rlPick ? moveToCoordinate(rlPick.move) : '—',
      reward: rlPick?.value != null ? `V ≈ ${rlPick.value.toFixed(2)}` : '—',
    });

    const randomAgent = new RandomAgent();
    const heuristic = new HeuristicAgent();
    const minimax = new MinimaxAgent(2);
    const randomPick = randomAgent.selectMove(state, moves);
    heuristic.selectMove(state, moves);
    const minimaxPick = minimax.selectMove(state, moves);
    rl.selectMove(state, moves, false);
    const mm = minimax.lastExplanation;

    setComparison([
      {
        agent: t('ailab.agentRandom'),
        move: randomPick ? moveToCoordinate(randomPick.move) : '—',
        basis: t('ailab.basisRandom'),
      },
      {
        agent: t('ailab.agentHeuristic'),
        move: heuristic.lastExplanation?.selected ? moveToCoordinate(heuristic.lastExplanation.selected.move) : '—',
        basis: t('ailab.basisHeuristic'),
      },
      {
        agent: t('ailab.agentMinimax'),
        move: minimaxPick ? moveToCoordinate(minimaxPick.move) : '—',
        basis: t('ailab.basisMinimax', {
          nodes: mm?.stats?.nodes?.toLocaleString() ?? '?',
          pruned: mm?.stats?.pruned?.toLocaleString() ?? '?',
          ms: mm?.stats?.timeMs ?? '?',
        }),
      },
      {
        agent: t('ailab.agentRl'),
        move: rl.lastExplanation?.selected ? moveToCoordinate(rl.lastExplanation.selected.move) : '—',
        basis: t('ailab.basisRl', { v: (rl.lastExplanation?.selected?.value ?? 0).toFixed(2) }),
      },
    ]);
  };

  const probeRewards = () => {
    const state = currentState();
    const moves = getLegalMoves(state);
    if (!moves.length) return;
    const greedy = { ...lab.agent.rewards };
    const pacifist = { ...lab.agent.rewards };
    for (const key of Object.keys(pacifist)) {
      if (key.startsWith('capture')) pacifist[key] = -Math.abs(pacifist[key]) - 5;
    }
    const configs = [
      [t('ailab.probeNormal'), lab.agent.rewards],
      [t('ailab.probeGreedy'), greedy],
      [t('ailab.probePacifist'), pacifist],
    ];
    setProbes(
      configs.map(([name, cfg]) => {
        const probe = new lab.agent.constructor(cfg, lab.agent.hyperparams, null);
        const pick = probe.selectMove(state, moves, false);
        return { name, move: pick ? moveToCoordinate(pick.move) : '—', reason: pick?.reason || '' };
      }),
    );
  };

  return (
    <Stack>
      <PageHeader title={t('ailab.title')} subtitle={t('ailab.subtitle')} />

      <Panel title={t('ailab.demoTitle')} actions={<Btn onClick={runAgents}>{t('ailab.run')}</Btn>}>
        <div className="flex flex-wrap gap-2">
          <div className="min-w-52 flex-[2] rounded-xl border border-border bg-surface p-3">
            <p className="text-[10px] font-semibold tracking-widest text-muted uppercase">{t('ailab.stateLabel')}</p>
            {demo ? <VectorStrip values={demo.vector} /> : <p className="mt-1 text-sm text-muted">{t('ailab.stateEmpty')}</p>}
          </div>
          <MetricCard label={t('ailab.actionLabel')} value={demo?.action || '—'} />
          <MetricCard label={t('ailab.rewardLabel')} value={demo?.reward || '—'} />
          <MetricCard label={t('ailab.nextLabel')} value={demo ? t('ailab.nextValue') : '—'} />
        </div>
      </Panel>

      <Panel title={t('ailab.compareTitle')}>
        {comparison ? (
          <DataTable
            label={t('ailab.compareLabel')}
            columns={[
              { key: 'agent', label: t('ailab.colAgent') },
              { key: 'move', label: t('ailab.colMove') },
              { key: 'basis', label: t('ailab.colBasis') },
            ]}
            rows={comparison.map(row => ({
              id: row.agent,
              cells: [row.agent, <span key="m" className="font-mono">{row.move}</span>, <span key="b" className="font-mono text-xs">{row.basis}</span>],
            }))}
          />
        ) : (
          <p className="text-sm text-muted">{t('ailab.compareEmpty')}</p>
        )}
      </Panel>

      <Panel title={t('ailab.probeTitle')} actions={<Btn onClick={probeRewards}>{t('ailab.probeRun')}</Btn>}>
        {probes ? (
          <div className="grid gap-3 md:grid-cols-3">
            {probes.map(probe => (
              <div key={probe.name} className="rounded-xl border border-border bg-surface p-3.5">
                <h4 className="text-sm font-bold">{probe.name}</h4>
                <p className="mt-1 font-mono text-sm">{probe.move}</p>
                <p className="mt-1 text-xs text-muted">{probe.reason}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">{t('ailab.probeEmpty')}</p>
        )}
      </Panel>

      <Panel title={t('ailab.notesTitle')}>
        <p className="text-sm text-muted">{t('ailab.notesText')}</p>
      </Panel>
    </Stack>
  );
}
