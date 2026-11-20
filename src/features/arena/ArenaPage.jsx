/**
 * ArenaPage.jsx — Real matches between agent kinds (Random, Heuristic,
 * Minimax, RL) with an honest, persistent scoreboard in localStorage.
 */

import { useEffect, useRef, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { DataTable, LogView } from '../../shared/ui/data.jsx';
import { NumberInput, SelectInput } from '../../shared/ui/fields.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';
import { readLocalJson, writeLocalJson } from '../../shared/lib/storage.js';
import { useLog } from '../../shared/hooks/log.js';
import { RandomAgent } from '../../ai/randomAgent.js';
import { HeuristicAgent } from '../../ai/heuristicAgent.js';
import { MinimaxAgent } from '../../ai/minimaxAgent.js';
import { START_FEN, parseFen } from '../../chess/board.js';
import { applyMoveToState, cloneState, getGameStatus, getLegalMoves } from '../../chess/rules.js';

const ARENA_KEY = 'chess-ai-lab.arena.v1';

const AGENT_KINDS = ['random', 'heuristic', 'minimax', 'rl', 'human'];

export default function ArenaPage() {
  const { lab } = useLab();
  const { t, formatPercent } = useI18n();
  const { lines, log } = useLog();
  const agents = AGENT_KINDS.map(kind => ({ value: kind, label: t(`arena.agents.${kind}`) }));
  const kindLabel = kind => {
    const key = `arena.kinds.${kind}`;
    const label = t(key);
    return label === key ? kind : label;
  };
  const [white, setWhite] = useState('random');
  const [black, setBlack] = useState('heuristic');
  const [games, setGames] = useState(10);
  const [running, setRunning] = useState(false);
  const [stats, setStats] = useState(() => loadArena());
  const cancel = useRef(false);

  useEffect(() => () => {
    cancel.current = true;
  }, []);

  const makeAgent = kind => {
    if (kind === 'random') return new RandomAgent();
    if (kind === 'heuristic') return new HeuristicAgent();
    if (kind === 'minimax') return new MinimaxAgent(2);
    if (kind === 'rl') return lab.agent;
    return null;
  };

  const playMatch = (kindW, kindB) =>
    new Promise(resolve => {
      const pos = parseFen(START_FEN);
      const state = {
        board: pos.board,
        turn: pos.turn,
        castling: pos.castling,
        epSquare: pos.epSquare,
        halfmove: pos.halfmove,
        fullmove: pos.fullmove,
      };
      const agentW = makeAgent(kindW);
      const agentB = makeAgent(kindB);
      const keys = [];
      let rewardW = 0;
      let rewardB = 0;
      let plies = 0;

      const step = () => {
        const status = getGameStatus(state, keys);
        if (status.over || plies >= 160) {
          resolve({ winner: status.result === 'checkmate' ? status.winner : null, rewardW, rewardB, plies });
          return;
        }
        const moves = getLegalMoves(state);
        if (!moves.length) {
          resolve({ winner: null, rewardW, rewardB, plies });
          return;
        }
        const agent = state.turn === 'w' ? agentW : agentB;
        const pick = agent.selectMove(state, moves, agent === lab.agent);
        if (!pick) {
          resolve({ winner: null, rewardW, rewardB, plies });
          return;
        }
        const moverColor = state.turn;
        if (agent === lab.agent) {
          const after = cloneState(state);
          applyMoveToState(after, pick.move);
          const { reward } = lab.agent.rewardForMove(state, pick.move, after);
          if (moverColor === 'w') rewardW += reward;
          else rewardB += reward;
        }
        applyMoveToState(state, pick.move);
        keys.push(`${state.turn}|${state.board.map(p => (p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '.')).join('')}`);
        plies++;
        setTimeout(step, 0);
      };
      step();
    });

  const run = async () => {
    if (running) {
      cancel.current = true;
      return;
    }
    if (white === 'human' || black === 'human') {
      log(t('arena.humanNote'), 'warn');
      return;
    }
    const total = games || 1;
    setRunning(true);
    cancel.current = false;
    const next = loadArena();
    const key = `${white}-vs-${black}`;
    next[key] = next[key] || { games: 0, wWins: 0, bWins: 0, draws: 0, rewardW: 0, rewardB: 0 };

    for (let g = 0; g < total && !cancel.current; g++) {
      const result = await playMatch(white, black);
      next[key].games++;
      if (result.winner === 'w') next[key].wWins++;
      else if (result.winner === 'b') next[key].bWins++;
      else next[key].draws++;
      next[key].rewardW += result.rewardW;
      next[key].rewardB += result.rewardB;
      setStats({ ...next });
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    saveArena(next);
    setStats({ ...next });
    setRunning(false);
    log(cancel.current ? t('arena.stopped') : t('arena.completed', { count: total }), 'info');
  };

  const ranking = rankAgents(stats);

  return (
    <Stack>
      <PageHeader title={t('arena.title')} subtitle={t('arena.subtitle')} />

      <Panel title={t('arena.matchup')}>
        <div className="grid max-w-3xl gap-x-4 sm:grid-cols-3">
          <SelectInput label={t('arena.whiteAgent')} options={agents} value={white} onChange={setWhite} />
          <SelectInput label={t('arena.blackAgent')} options={agents} value={black} onChange={setBlack} />
          <NumberInput label={t('arena.games')} value={games} min={1} max={200} step={1} onChange={setGames} />
        </div>
        <ButtonGroup className="mt-3">
          <Btn onClick={run}>{t(running ? 'arena.stop' : 'arena.run')}</Btn>
          <SecondaryButton
            size="sm"
            onClick={() => {
              saveArena({});
              setStats({});
              log(t('arena.cleared'), 'warn');
            }}
          >
            {t('arena.clear')}
          </SecondaryButton>
        </ButtonGroup>
        <div className="mt-3">
          <LogView lines={lines} />
        </div>
      </Panel>

      <Panel title={t('arena.results')}>
        <DataTable
          label={t('arena.resultsLabel')}
          columns={[
            { key: 'matchup', label: t('arena.colMatchup') },
            { key: 'games', label: t('arena.colGames') },
            { key: 'white', label: t('arena.colWhite') },
            { key: 'black', label: t('arena.colBlack') },
            { key: 'draws', label: t('arena.colDraws') },
            { key: 'reward', label: t('arena.colReward') },
          ]}
          rows={Object.entries(stats).map(([key, value]) => {
            const [kw, kb] = key.split('-vs-');
            return {
              id: key,
              cells: [
                t('arena.matchupLine', { white: kindLabel(kw), black: kindLabel(kb) }),
                String(value.games),
                String(value.wWins),
                String(value.bWins),
                String(value.draws),
                value.games ? (value.rewardW / value.games).toFixed(1) : '—',
              ],
            };
          })}
          emptyText={t('arena.noResults')}
        />
      </Panel>

      <Panel title={t('arena.ranking')}>
        <DataTable
          label={t('arena.rankingLabel')}
          columns={[
            { key: 'rank', label: t('arena.colRank') },
            { key: 'agent', label: t('arena.colAgent') },
            { key: 'games', label: t('arena.colGames') },
            { key: 'rate', label: t('arena.colRate') },
          ]}
          rows={ranking.map((row, index) => ({
            id: row.kind,
            cells: [`#${index + 1}`, kindLabel(row.kind), String(row.games), formatPercent(row.rate, 1)],
          }))}
          emptyText={t('arena.noRanking')}
        />
      </Panel>
    </Stack>
  );
}

function loadArena() {
  return readLocalJson(ARENA_KEY, {});
}

function saveArena(stats) {
  writeLocalJson(ARENA_KEY, stats);
}

function rankAgents(stats) {
  const totals = {};
  for (const [key, value] of Object.entries(stats)) {
    const [kw, kb] = key.split('-vs-');
    totals[kw] = totals[kw] || { games: 0, wins: 0 };
    totals[kb] = totals[kb] || { games: 0, wins: 0 };
    totals[kw].games += value.games;
    totals[kw].wins += value.wWins;
    totals[kb].games += value.games;
    totals[kb].wins += value.bWins;
  }
  return Object.entries(totals)
    .map(([kind, total]) => ({ kind, ...total, rate: total.games ? total.wins / total.games : 0 }))
    .sort((a, b) => b.rate - a.rate);
}
