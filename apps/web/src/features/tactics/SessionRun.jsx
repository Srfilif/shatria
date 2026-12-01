/**
 * SessionRun.jsx — Live puzzle attempt on the real board.
 *
 * Checks every ply of the solution line, plays forced opponent replies and
 * records the attempt once, when the puzzle is solved or recorded as failed.
 * Remounts per puzzle run, so timers and board state never leak across runs.
 */

import { useEffect, useRef, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { useBoardStrings, useExerciseBoard } from '../../shared/hooks/boards.js';
import { useInterval } from '../../shared/hooks/timers.js';
import { formatTime } from '../../shared/lib/format.js';
import { Panel } from '../../shared/ui/cards.jsx';
import { ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Banner, Progress, Tag, TagRow } from '../../shared/ui/feedback.jsx';
import { Grid2, PageHeader, Stack } from '../../shared/ui/layout.jsx';

const PLY_DELAY = 380;
const WRONG_RESET_DELAY = 850;
const SOLVED_DELAY = 420;

export default function SessionRun({ puzzle, onDone, onLeave }) {
  const { profile } = useLab();
  const auth = useAuth();
  const { toast, confirm } = useFeedback();
  const { t } = useI18n();
  const boardStrings = useBoardStrings();
  const line = puzzle.solution;

  const [ply, setPly] = useState(0);
  const [status, setStatus] = useState(() => t('puzzle.yourMove'));
  const [feedback, setFeedback] = useState(null);
  const [moves, setMoves] = useState([]);
  const [hints, setHints] = useState([]);
  const [mistakes, setMistakes] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const sessionRef = useRef({ ply: 0, currentFen: puzzle.fen, ended: false, startedAt: Date.now(), mistakes: 0, hintsUsed: 0 });
  const timers = useRef([]);
  const { hostRef, boardRef } = useExerciseBoard({
    fen: puzzle.fen,
    strings: boardStrings,
    onMove: ({ uci, move, san }) => handleMove(uci, move, san),
  });

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useInterval(() => {
    if (!sessionRef.current.ended) setElapsed(Date.now() - sessionRef.current.startedAt);
  }, 250);

  const later = (fn, ms) => {
    timers.current.push(setTimeout(fn, ms));
  };

  const submit = solved => {
    const session = sessionRef.current;
    if (session.ended) return;
    session.ended = true;
    const total = Date.now() - session.startedAt;
    const outcome = profile.recordTactic(puzzle, { solved, timeMs: total, hintsUsed: session.hintsUsed });
    auth.recordTactic({
      puzzleId: puzzle.id,
      rating: puzzle.rating || 800,
      solved,
      timeMs: total,
      hintsUsed: session.hintsUsed,
    }).then(event => {
      if (event?.coins) toast(t('auth.savedCoins', { coins: event.coins }), 'success');
    });
    onDone({ puzzle, solved, outcome, elapsed: total, hintsUsed: session.hintsUsed, mistakes: session.mistakes });
  };

  const handleMove = (uci, move, san) => {
    const session = sessionRef.current;
    if (session.ended) return;
    const board = boardRef.current;
    const expected = line[session.ply];

    if (String(uci).toLowerCase() === String(expected).toLowerCase()) {
      board?.lock();
      board?.highlightIndex(move.to, 'success');
      setMoves(previous => [...previous, { san, color: 'solver' }]);
      session.ply += 1;
      setPly(session.ply);
      if (session.ply >= line.length) {
        setFeedback({ tone: 'success', message: t('puzzle.solved') });
        setStatus(t('puzzle.statusSolved'));
        later(() => submit(true), SOLVED_DELAY);
        return;
      }
      setFeedback({ tone: 'success', message: t('puzzle.correctReply') });
      setStatus(t('puzzle.statusReply'));
      later(() => {
        if (session.ended) return;
        const reply = line[session.ply];
        const sanReply = board?.applyUci(reply);
        if (sanReply) setMoves(previous => [...previous, { san: sanReply, color: 'opponent' }]);
        session.ply += 1;
        setPly(session.ply);
        session.currentFen = board?.game.toFen() || session.currentFen;
        board?.unlock();
        setFeedback(null);
        setStatus(t('puzzle.yourMove'));
      }, PLY_DELAY);
      return;
    }

    session.mistakes += 1;
    setMistakes(session.mistakes);
    board?.lock();
    board?.highlightIndex(move.to, 'error');
    setFeedback({
      tone: 'warning',
      message: t(session.mistakes >= 2 ? 'puzzle.wrongTwice' : 'puzzle.wrong'),
    });
    if (session.mistakes >= 2 && puzzle.hints[0] && !hints.length) {
      setHints([puzzle.hints[0]]);
    }
    later(() => {
      if (session.ended) return;
      board?.reset(session.currentFen);
      board?.clearHighlights();
    }, WRONG_RESET_DELAY);
  };

  const leave = async () => {
    if (!sessionRef.current.ended && sessionRef.current.ply > 0) {
      const ok = await confirm({
        title: t('puzzle.leaveTitle'),
        message: t('puzzle.leaveText'),
        confirmLabel: t('puzzle.leaveConfirm'),
      });
      if (!ok) return;
    }
    onLeave();
  };

  const showHint = () => {
    const session = sessionRef.current;
    if (session.ended) return;
    if (session.hintsUsed >= puzzle.hints.length) {
      toast(t('puzzle.noMoreHints'), 'info');
      return;
    }
    const hint = puzzle.hints[session.hintsUsed];
    session.hintsUsed += 1;
    setHintsUsed(session.hintsUsed);
    setHints(previous => [...previous, hint]);
  };

  const giveUp = async (title, message, confirmLabel) => {
    if (sessionRef.current.ended) return;
    const ok = await confirm({ title, message, confirmLabel, danger: true });
    if (!ok) return;
    submit(false);
  };

  const summary = profile.getSummary();
  const progress = ply / line.length;

  return (
    <Stack>
      <PageHeader
        title={puzzle.title}
        subtitle={t('puzzle.subtitle', { theme: puzzle.themeLabel, rating: puzzle.rating })}
        actions={
          <SecondaryButton size="sm" onClick={leave}>
            {t('puzzle.leave')}
          </SecondaryButton>
        }
      />

      <Grid2>
        <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm font-bold">{status}</p>
            <p className="flex items-center gap-3 text-xs text-muted">
              <span className="font-mono" aria-label={t('puzzle.elapsed')}>
                {formatTime(elapsed)}
              </span>
              <span>{t('puzzle.ratingNow', { rating: summary.tacticsRating })}</span>
            </p>
          </div>
          <div ref={hostRef} className="flex justify-center" />
          <div className="mt-3">
            <Progress
              value={progress}
              label={t('puzzle.progress', { ply, total: line.length })}
              valueText={`${Math.round(progress * 100)}%`}
            />
          </div>
          {feedback && (
            <div className="mt-3" role="status" aria-live="polite">
              <Banner tone={feedback.tone}>
                <strong>{feedback.message}</strong>
              </Banner>
            </div>
          )}
          {moves.length > 0 && (
            <div className="mt-3 flex min-h-9 flex-wrap items-center gap-1 rounded-lg border border-border bg-surface p-2">
              {moves.map((entry, index) => (
                <span
                  key={index}
                  className={`rounded px-1.5 py-0.5 font-mono text-xs ${
                    entry.color === 'solver' ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'
                  }`}
                >
                  {entry.san}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Panel title={t('puzzle.position')}>
            <TagRow>
              <Tag tone="theme">{puzzle.themeLabel}</Tag>
              <Tag tone="rating">{puzzle.rating}</Tag>
              {puzzle.mateIn ? <Tag tone="danger">{t('puzzle.mateIn', { count: puzzle.mateIn })}</Tag> : null}
            </TagRow>
            <p className="mt-2 text-sm text-muted">{t(ply === 0 ? 'puzzle.toMove' : 'puzzle.lineContinues')}</p>
            <p className="mt-2 rounded-lg border border-border bg-surface p-2 font-mono text-[11px] break-all">{puzzle.fen}</p>
            <ButtonGroup className="mt-3">
              <SecondaryButton size="sm" onClick={showHint}>
                {t('puzzle.hint')}
              </SecondaryButton>
              <SecondaryButton
                size="sm"
                onClick={() => giveUp(t('puzzle.solutionTitle'), t('puzzle.solutionText'), t('puzzle.solutionConfirm'))}
              >
                {t('puzzle.solution')}
              </SecondaryButton>
              <SecondaryButton
                size="sm"
                onClick={() => giveUp(t('puzzle.resignTitle'), t('puzzle.resignText'), t('puzzle.resignConfirm'))}
              >
                {t('puzzle.resign')}
              </SecondaryButton>
            </ButtonGroup>
            {hints.map((hint, index) => (
              <p key={index} className="mt-2 rounded-r-lg border-l-3 border-warning bg-warning/10 px-2.5 py-2 text-xs">
                <strong>{t('puzzle.hintLabel', { n: index + 1 })} </strong>
                {hint}
              </p>
            ))}
          </Panel>

          <Panel title={t('puzzle.session')}>
            <div className="grid grid-cols-3 gap-2 text-center">
              <SessionMini label={t('puzzle.mistakes')} value={mistakes} />
              <SessionMini label={t('puzzle.hints')} value={hintsUsed} />
              <SessionMini label={t('puzzle.plies')} value={ply} />
            </div>
            <p className="mt-2 text-xs text-muted">{t('puzzle.sessionNote')}</p>
          </Panel>
        </div>
      </Grid2>
    </Stack>
  );
}

function SessionMini({ label, value }) {
  return (
    <div>
      <p className="font-extrabold">{String(value)}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
