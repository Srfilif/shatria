/**
 * PlayPage.jsx — Player vs Player, Player vs Bot and the AI Thinking Mode.
 *
 * Game state lives in usePlayGame; this page composes the board, the setup
 * sidebar and the collapsible analysis sections.
 */

import { Accordion } from '@heroui/react';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { LogView } from '../../shared/ui/data.jsx';
import { SelectInput, ToggleInput } from '../../shared/ui/fields.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';
import { BOT_LEVELS } from '../../ai/botLevels.js';
import { usePlayGame } from './usePlayGame.js';
import ThinkingPanel from './ThinkingPanel.jsx';
import RewardEditor from './RewardEditor.jsx';
import { CapturedPieces, MoveHistory } from './gameViews.jsx';

const LAB_AGENT_KINDS = ['heuristic', 'minimax', 'rl', 'nn', 'random'];

export default function PlayPage() {
  const { game, lab, lines, log, decision, promotion, setPromotion, board, actions } = usePlayGame();
  const { t } = useI18n();
  const status = game.status;
  const turnName = t(game.state.turn === 'w' ? 'play.white' : 'play.black');

  const opponents = [
    ...BOT_LEVELS.map(level => ({
      value: level.id,
      label: `${level.icon} ${t(`bots.${level.id}.name`)} (${level.rating})`,
    })),
    ...LAB_AGENT_KINDS.map(kind => ({ value: kind, label: t(`play.agents.${kind}`) })),
  ];

  return (
    <Stack>
      <PageHeader title={t('play.title')} subtitle={t('play.subtitle')} />

      <div className="flex flex-wrap items-start justify-center gap-5">
        <div ref={board.hostRef} className="flex justify-center" />

        <div className="flex min-w-0 max-w-md flex-1 basis-80 flex-col gap-3">
          <Panel>
            <p className="text-center text-lg font-bold">
              {status.over
                ? status.result === 'checkmate'
                  ? t('play.mate', { winner: t(status.winner === 'w' ? 'play.white' : 'play.black') })
                  : t('play.draw', { result: t(`play.results.${status.result}`) })
                : t('play.toMove', { turn: turnName })}
            </p>
            <p className="mt-1 text-center text-xs text-muted">
              {status.over
                ? ''
                : status.inCheck
                  ? t('play.checkWarn')
                  : t('play.moveInfo', { move: game.state.fullmove, count: game.legalMoves.length })}
            </p>
            {promotion && (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                <span className="text-xs text-muted">{t('play.promoteTo')}</span>
                {['q', 'r', 'b', 'n'].map(type => (
                  <Btn
                    key={type}
                    size="sm"
                    onClick={() => {
                      actions.attemptMove({ ...promotion, promotion: type });
                      setPromotion(null);
                    }}
                  >
                    {type.toUpperCase()}
                  </Btn>
                ))}
              </div>
            )}
          </Panel>

          <ButtonGroup className="justify-center">
            <Btn size="sm" onClick={actions.restart}>
              {t('play.restart')}
            </Btn>
            <SecondaryButton size="sm" onClick={actions.undo} disabled={!lab.settings.allowUndo}>
              {t('play.undo')}
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={actions.flip}>
              {t('play.flip')}
            </SecondaryButton>
          </ButtonGroup>
          <ButtonGroup className="justify-center">
            <SecondaryButton size="sm" onClick={actions.exportPgn}>
              {t('play.export')}
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={actions.loadPgn}>
              {t('play.load')}
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={actions.analyze}>
              {t('play.analyze')}
            </SecondaryButton>
          </ButtonGroup>

          <Panel title={t('play.setup')}>
            <div className="grid gap-3">
              <SelectInput
                label={t('play.mode')}
                options={[
                  { value: 'pvp', label: t('play.modePvp') },
                  { value: 'pvb', label: t('play.modePvb') },
                ]}
                value={lab.settings.chessMode}
                onChange={actions.setMode}
              />
              <SelectInput
                label={t('play.color')}
                options={[
                  { value: 'w', label: t('play.white') },
                  { value: 'b', label: t('play.black') },
                ]}
                value={lab.settings.playerColor}
                onChange={actions.setColor}
              />
              <SelectInput label={t('play.opponent')} options={opponents} value={lab.settings.botKind} onChange={actions.setBot} />
              <ToggleInput label={t('play.allowUndo')} checked={lab.settings.allowUndo} onChange={actions.setAllowUndo} />
              <ToggleInput label={t('play.thinking')} checked={lab.settings.thinkingMode} onChange={actions.setThinking} />
              <ToggleInput label={t('play.explain')} checked={lab.settings.explainAI} onChange={actions.setExplain} />
            </div>
          </Panel>

          <Panel title={t('play.captured')}>
            <CapturedPieces game={game} />
          </Panel>

          <Panel title={t('play.history')}>
            <MoveHistory game={game} />
          </Panel>
        </div>
      </div>

      <Accordion allowsMultipleExpanded defaultExpandedKeys={[]}>
        <Accordion.Item id="thinking">
          <Accordion.Heading>
            <Accordion.Trigger>
              {t('play.thinkingPanel')}
              <Accordion.Indicator />
            </Accordion.Trigger>
          </Accordion.Heading>
          <Accordion.Panel>
            <Accordion.Body>
              <ThinkingPanel decision={decision} />
            </Accordion.Body>
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item id="rewards">
          <Accordion.Heading>
            <Accordion.Trigger>
              {t('play.rewardsPanel')}
              <Accordion.Indicator />
            </Accordion.Trigger>
          </Accordion.Heading>
          <Accordion.Panel>
            <Accordion.Body>
              <RewardEditor lab={lab} log={log} />
            </Accordion.Body>
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item id="log">
          <Accordion.Heading>
            <Accordion.Trigger>
              {t('play.logPanel')}
              <Accordion.Indicator />
            </Accordion.Trigger>
          </Accordion.Heading>
          <Accordion.Panel>
            <Accordion.Body>
              <LogView lines={lines} maxHeight={220} />
            </Accordion.Body>
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
    </Stack>
  );
}
