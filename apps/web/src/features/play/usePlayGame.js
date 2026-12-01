/**
 * usePlayGame.js — Full game state for Player vs Player / Player vs Bot.
 *
 * Owns the board bridge, bot scheduling, game events, PGN import/export and
 * result persistence. The page stays declarative: it renders status, history
 * and captured pieces from the game and calls these actions.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useBoardVisualizer } from '../../shared/hooks/boards.js';
import { useGameListener } from '../../shared/hooks/game.js';
import { useLog } from '../../shared/hooks/log.js';
import { datedFilename, downloadFile } from '../../shared/lib/files.js';
import { moveToCoordinate } from '../../chess/moves.js';
import { BOT_LEVELS } from '../../ai/botLevels.js';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { useBoardStrings } from '../../shared/hooks/boards.js';
import {
  displayOpponentName,
  gameHeaders as buildHeaders,
  initialFlipped,
  opponentName as resolveOpponent,
} from './gameMeta.js';

const BOT_DELAY = 550;

function newGameId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `game-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function usePlayGame() {
  const { lab, game, refresh } = useLab();
  const auth = useAuth();
  const { toast, prompt } = useFeedback();
  const { t } = useI18n();
  const boardStrings = useBoardStrings();
  const { lines, log } = useLog();

  const [tick, setTick] = useState(0);
  const [decision, setDecision] = useState(null);
  const [promotion, setPromotion] = useState(null);
  const [flipped, setFlipped] = useState(() => initialFlipped(lab.settings));

  const botTimer = useRef(null);
  const gameRecorded = useRef(false);
  const startedAt = useRef(Date.now());

  const { hostRef, vizRef } = useBoardVisualizer(
    game,
    {
      onSquareClick: index => onSquareClick(index),
      onDropMove: (from, to) => onDropMove(from, to),
    },
    { flipped, strings: boardStrings },
  );

  useEffect(() => () => clearTimeout(botTimer.current), []);

  const rerender = useCallback(() => setTick(value => value + 1), []);

  // ------------------------------------------------------------------ helpers
  const opponentName = useCallback(() => resolveOpponent(lab.settings.botKind), [lab]);
  const gameHeaders = useCallback(() => buildHeaders({ lab, game }), [lab, game]);

  /** Save a finished human-vs-bot game to the learner profile (once). */
  const saveCompletedGame = useCallback(
    status => {
      if (gameRecorded.current) return;
      gameRecorded.current = true;
      if (lab.settings.chessMode !== 'pvb') {
        log(t('play.pvpNote'), 'info');
        return;
      }
      const outcome = status.result === 'checkmate' ? (status.winner === lab.settings.playerColor ? 'win' : 'loss') : 'draw';
      const pgn = game.toPgn(gameHeaders());
      const gameId = newGameId();
      const record = lab.profile.recordGame({
        id: gameId,
        outcome,
        mode: 'pvb',
        moves: game.history.length,
        pgn,
        opponent: opponentName(),
        playerColor: lab.settings.playerColor,
        durationMs: Date.now() - startedAt.current,
      });
      auth.recordGame({
        gameId,
        outcome,
        mode: 'pvb',
        moves: game.history.length,
        pgn,
        opponent: opponentName(),
        botId: lab.settings.botKind,
        playerColor: lab.settings.playerColor,
      }).then(event => {
        if (event?.coins) toast(t('auth.savedCoins', { coins: event.coins }), 'success');
      });
      const message = t(outcome === 'win' ? 'play.savedWin' : outcome === 'loss' ? 'play.savedLoss' : 'play.savedDraw');
      const withXp = t('play.savedXp', { message, xp: record.xp });
      log(withXp, 'success');
      for (const achievement of record.achievements || []) {
        log(
          t('play.achievementLog', {
            icon: achievement.icon,
            title: t(`achievements.${achievement.id}.title`),
            xp: achievement.xp,
          }),
          'success',
        );
      }
      toast(withXp, 'success');
      refresh();
    },
    [auth, game, gameHeaders, lab, log, opponentName, refresh, t, toast],
  );

  const maybeBotMoves = useCallback(() => {
    clearTimeout(botTimer.current);
    if (lab.settings.chessMode !== 'pvb') return;
    if (game.isGameOver) return;
    if (game.state.turn === lab.settings.playerColor) return;

    botTimer.current = setTimeout(() => {
      const moves = game.legalMoves;
      if (!moves.length) return;
      const picked = lab.playBotMove(lab.settings.botKind, game.state, moves);
      if (!picked) return;

      // Named levels describe themselves from translatable data; lab agents
      // keep their dynamic English internals.
      const reason = picked.level
        ? picked.blundered
          ? t('play.blunderReason', {
              name: t(`bots.${picked.level.id}.name`),
              description: t(`bots.${picked.level.id}.description`),
            })
          : t('play.searchReason', {
              name: t(`bots.${picked.level.id}.name`),
              depth: picked.level.depth,
              description: t(`bots.${picked.level.id}.description`),
            })
        : picked.reason || '';

      if (lab.settings.thinkingMode && picked.candidates) {
        lab.lastDecision = {
          candidates: picked.candidates,
          reason,
          state: game.state,
          baseFeatures: picked.baseFeatures,
        };
        setDecision(lab.lastDecision);
      }

      const result = game.makeMove(picked.move);
      if (result.ok && lab.settings.explainAI) {
        log(t('play.botPlayed', { opponent: displayOpponentName(lab.settings.botKind, t), san: result.san, reason }), 'info');
      }
      if (picked.stats && lab.settings.thinkingMode) {
        log(
          t('play.searchStats', {
            nodes: picked.stats.nodes.toLocaleString(),
            pruned: picked.stats.pruned.toLocaleString(),
            leafs: picked.stats.leafEvals.toLocaleString(),
            ms: picked.stats.timeMs,
          }),
          'info',
        );
      }
    }, BOT_DELAY);
  }, [game, lab, log, t]);

  // ------------------------------------------------------------------ events
  useGameListener(game, 'move', () => {
    const viz = vizRef.current;
    const last = game.history[game.history.length - 1];
    if (last) viz?.setLastMove(last.move);
    viz?.clearSelection();
    if (lab.settings.thinkingMode && lab.lastDecision) viz?.setCandidates([]);
    setPromotion(null);
    rerender();
    maybeBotMoves();
  });

  useGameListener(game, 'status', status => {
    rerender();
    if (status.over) {
      const msg =
        status.result === 'checkmate'
          ? t('play.logMate', { winner: t(status.winner === 'w' ? 'play.white' : 'play.black') })
          : t('play.logDraw', { result: t(`play.results.${status.result}`) });
      log(msg, status.result === 'checkmate' ? 'success' : 'warn');
      lab.recordGameResult(status.result, status.winner);
      saveCompletedGame(status);
    } else if (status.inCheck) {
      log(t('play.logCheck'), 'warn');
    }
  });

  // Re-show the last decision when reopening the page.
  useEffect(() => {
    if (lab.lastDecision && lab.settings.thinkingMode) setDecision(lab.lastDecision);
    maybeBotMoves();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the check indicator in sync after every game change.
  useEffect(() => {
    const status = game.status;
    vizRef.current?.setCheck(!status.over && status.inCheck ? game.state.turn : null);
  }, [game, tick, vizRef]);

  // ------------------------------------------------------------------ actions
  const attemptMove = useCallback(
    move => {
      const result = game.makeMove(move);
      if (!result.ok) {
        log(t('play.logIllegal', { move: moveToCoordinate(move) }), 'error');
        vizRef.current?.clearSelection();
      }
    },
    [game, log, t, vizRef],
  );

  function onSquareClick(index) {
    const viz = vizRef.current;
    if (!viz || game.isGameOver) return;
    const piece = game.pieceAt(index);

    if (viz.selected === index) {
      viz.clearSelection();
      return;
    }

    if (viz.selected != null) {
      const moves = viz.legalTargets.get(index);
      if (moves) {
        if (moves.promotion) setPromotion(moves);
        else attemptMove(moves);
        return;
      }
    }

    if (piece && piece.color === game.state.turn) {
      if (lab.settings.chessMode === 'pvb' && game.state.turn !== lab.settings.playerColor) {
        log(t('play.logBotTurn'), 'warn');
        return;
      }
      viz.highlightSelection(index, game.movesFrom(index));
    } else {
      viz.clearSelection();
    }
  }

  function onDropMove(from, to) {
    const viz = vizRef.current;
    if (!viz || game.isGameOver) return;
    if (lab.settings.chessMode === 'pvb' && game.state.turn !== lab.settings.playerColor) {
      log(t('play.logBotTurn'), 'warn');
      return;
    }
    const move = viz.legalTargets.get(to);
    if (!move || move.from !== from) return;
    if (move.promotion) setPromotion(move);
    else attemptMove(move);
  }

  const restart = useCallback(() => {
    game.reset();
    gameRecorded.current = false;
    startedAt.current = Date.now();
    const viz = vizRef.current;
    if (viz) {
      viz.selected = null;
      viz.legalTargets = new Map();
      viz.lastMove = null;
      viz.setCandidates([]);
    }
    lab.lastDecision = null;
    setDecision(null);
    setPromotion(null);
    setFlipped(initialFlipped(lab.settings));
    rerender();
    maybeBotMoves();
  }, [game, lab, maybeBotMoves, rerender, vizRef]);

  const undo = useCallback(() => {
    if (!lab.settings.allowUndo) return;
    const steps = lab.settings.chessMode === 'pvb' && game.history.length > 1 ? 2 : 1;
    for (let i = 0; i < steps; i++) {
      if (!game.undo()) break;
    }
    rerender();
  }, [game, lab, rerender]);

  const flip = useCallback(() => {
    setFlipped(value => {
      lab.settings.boardFlipped = !value;
      lab.saveSettings();
      return !value;
    });
  }, [lab]);

  const exportPgn = useCallback(() => {
    if (!game.history.length) {
      toast(t('play.needGame'), 'warn');
      return;
    }
    downloadFile(datedFilename('chess-ai-lab', 'pgn'), game.toPgn(gameHeaders()), 'application/x-chess-pgn');
    toast(t('play.exported'), 'success');
  }, [game, gameHeaders, t, toast]);

  const loadPgn = useCallback(async () => {
    const text = await prompt({
      title: t('play.loadTitle'),
      label: t('play.loadLabel'),
      confirmLabel: t('play.loadConfirm'),
      rows: 12,
    });
    if (text == null || !text.trim()) return;
    try {
      gameRecorded.current = true;
      game.loadPgn(text);
      const viz = vizRef.current;
      if (viz) {
        viz.selected = null;
        viz.legalTargets = new Map();
        const last = game.history[game.history.length - 1];
        viz.lastMove = last ? last.move : null;
        viz.clearSelection();
      }
      rerender();
      log(t('play.loaded', { count: game.history.length }), 'success');
    } catch (err) {
      gameRecorded.current = false;
      log(t('play.rejected', { error: err.message }), 'error');
      toast(t('play.invalidPgn'), 'error');
    }
  }, [game, log, prompt, rerender, t, toast, vizRef]);

  const analyze = useCallback(() => {
    if (!game.history.length) {
      toast(t('play.needGame'), 'warn');
      return;
    }
    lab.pendingAnalysisPgn = game.toPgn(gameHeaders());
    lab.navigate('analysis');
  }, [game, gameHeaders, lab, t, toast]);

  const setMode = useCallback(
    value => {
      lab.settings.chessMode = value;
      lab.saveSettings();
      restart();
    },
    [lab, restart],
  );

  const setColor = useCallback(
    value => {
      lab.settings.playerColor = value;
      lab.saveSettings();
      restart();
    },
    [lab, restart],
  );

  const setBot = useCallback(
    value => {
      lab.settings.botKind = value;
      lab.saveSettings();
      const level = BOT_LEVELS.find(item => item.id === value);
      if (level) {
        log(
          t('play.opponentSet', {
            name: t(`bots.${level.id}.name`),
            description: t(`bots.${level.id}.description`),
            rating: level.rating,
          }),
          'info',
        );
      } else log(t('play.agentSet', { kind: displayOpponentName(value, t) }), 'info');
      rerender();
    },
    [lab, log, rerender, t],
  );

  const setThinking = useCallback(
    value => {
      lab.settings.thinkingMode = value;
      lab.saveSettings();
      if (!value) {
        vizRef.current?.setCandidates([]);
        setDecision(null);
      } else if (lab.lastDecision) {
        setDecision(lab.lastDecision);
      }
      rerender();
    },
    [lab, rerender, vizRef],
  );

  const setExplain = useCallback(
    value => {
      lab.settings.explainAI = value;
      lab.saveSettings();
      rerender();
    },
    [lab, rerender],
  );

  const setAllowUndo = useCallback(
    value => {
      lab.settings.allowUndo = value;
      lab.saveSettings();
      rerender();
    },
    [lab, rerender],
  );

  return {
    game,
    lab,
    lines,
    log,
    decision,
    promotion,
    setPromotion,
    flipped,
    board: { hostRef, vizRef },
    actions: {
      attemptMove,
      restart,
      undo,
      flip,
      exportPgn,
      loadPgn,
      analyze,
      setMode,
      setColor,
      setBot,
      setThinking,
      setExplain,
      setAllowUndo,
    },
  };
}
