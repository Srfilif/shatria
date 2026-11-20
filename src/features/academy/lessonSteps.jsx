/**
 * lessonSteps.jsx — One component per academy exercise type.
 *
 * Every step is self-contained: it renders its question, tracks its own
 * attempts and reports through a tiny interface:
 *   api.record(ok)   — persist a graded attempt in the profile
 *   api.reveal()     — the learner asked to see the answer (no credit)
 *   api.done(ok)     — the step is finished; the player shows Continue
 *
 * Step content (questions, options, explanations) is authored curriculum and
 * renders as-is; only the chrome around it is translated.
 */

import { useMemo, useState } from 'react';
import { useBoardStrings, useExerciseBoard } from '../../shared/hooks/boards.js';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn, ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Banner } from '../../shared/ui/feedback.jsx';

const OPEN_BOARD = '7k/8/8/8/8/8/8/K7 w - - 0 1';

export function ReadStep({ step, isLast, onAdvance, onFinish }) {
  const { t } = useI18n();
  const boardStrings = useBoardStrings();
  const { hostRef } = useExerciseBoard({ fen: step.board?.fen || OPEN_BOARD, mode: 'square', resetKey: step.board?.fen, strings: boardStrings });
  return (
    <div>
      <h3 className="text-lg font-bold">{step.title}</h3>
      <p className="mt-2 text-sm whitespace-pre-line">{step.text}</p>
      {step.board?.fen ? (
        <>
          <div ref={hostRef} className="mt-4 flex justify-center" />
          {step.board.caption ? <p className="mt-1 text-center text-xs text-muted">{step.board.caption}</p> : null}
        </>
      ) : null}
      <div className="mt-4">
        <Btn onClick={isLast ? onFinish : onAdvance}>{t(isLast ? 'lesson.finish' : 'lesson.continue')}</Btn>
      </div>
    </div>
  );
}

export function ChoiceStep({ step, api }) {
  const { t } = useI18n();
  const isTrueFalse = step.type === 'true-false';
  const options = isTrueFalse ? [t('steps.trueOption'), t('steps.falseOption')] : step.options;
  const correctIndex = isTrueFalse ? (step.answer ? 0 : 1) : step.answer;
  const [answered, setAnswered] = useState(false);
  const [wrong, setWrong] = useState([]);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState(null);

  const pick = index => {
    if (answered) return;
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    if (index === correctIndex) {
      setAnswered(true);
      api.record(true);
      setFeedback({ tone: 'success', message: t('steps.choiceCorrect'), explanation: step.explanation });
      api.done(true);
    } else {
      setWrong(previous => [...previous, index]);
      api.record(false);
      setFeedback({
        tone: 'warning',
        message: t(nextAttempts >= 2 ? 'steps.choiceWrongTwice' : 'steps.choiceWrong'),
        explanation: step.explanation,
      });
    }
  };

  const reveal = () => {
    if (answered) return;
    setAnswered(true);
    api.reveal();
    setFeedback({ tone: 'warning', message: t('steps.revealed'), explanation: step.explanation });
    api.done(false);
  };

  return (
    <div>
      <h3 className="text-lg font-bold">{t(isTrueFalse ? 'steps.trueFalseTitle' : 'steps.choiceTitle')}</h3>
      <p className="mt-2 text-sm font-medium">{step.question || step.statement}</p>
      <div className="mt-3 flex flex-col gap-2">
        {options.map((option, index) => {
          const isCorrect = answered && index === correctIndex;
          const isWrong = wrong.includes(index);
          return (
            <button
              key={index}
              type="button"
              disabled={answered || isWrong}
              onClick={() => pick(index)}
              className={`flex items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left text-sm transition-colors disabled:cursor-default ${
                isCorrect ? 'border-success/60 bg-success/10' : isWrong ? 'border-danger/60 bg-danger/10' : 'hover:border-accent'
              }`}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-secondary text-xs font-bold">
                {String.fromCharCode(65 + index)}
              </span>
              <span>{option}</span>
            </button>
          );
        })}
      </div>
      <FeedbackBox feedback={feedback} />
      {!answered && (
        <div className="mt-3">
          <SecondaryButton size="sm" onClick={reveal}>
            {t('steps.showAnswer')}
          </SecondaryButton>
        </div>
      )}
    </div>
  );
}

export function SquareStep({ step, api }) {
  const { t } = useI18n();
  const boardStrings = useBoardStrings();
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [finished, setFinished] = useState(false);
  const { hostRef, boardRef } = useExerciseBoard({
    fen: OPEN_BOARD,
    mode: 'square',
    strings: boardStrings,
    onSquare: (index, square) => {
      if (finished) return;
      if (square === step.answer) {
        boardRef.current?.highlightIndex(index, 'success');
        setFinished(true);
        api.record(true);
        setFeedback({ tone: 'success', message: t('steps.squareCorrect', { square }), explanation: step.explanation });
        api.done(true);
      } else {
        boardRef.current?.highlightIndex(index, 'error');
        api.record(false);
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);
        if (nextAttempts >= 2) boardRef.current?.highlightSquare(step.answer, 'hint');
        setFeedback({
          tone: 'warning',
          message: t('steps.squareWrong', { square }),
          explanation: nextAttempts >= 2 ? t('steps.squareAnswer', { square: step.answer }) : step.explanation,
        });
      }
    },
  });

  const reveal = () => {
    if (finished) return;
    setFinished(true);
    api.reveal();
    boardRef.current?.highlightSquare(step.answer, 'hint');
    setFeedback({ tone: 'warning', message: t('steps.squareAnswer', { square: step.answer }), explanation: step.explanation });
    api.done(false);
  };

  return (
    <div>
      <h3 className="text-lg font-bold">{t('steps.squareTitle')}</h3>
      <p className="mt-2 text-sm font-medium">{step.question}</p>
      <div ref={hostRef} className="mt-4 flex justify-center" />
      <FeedbackBox feedback={feedback} />
      {!finished && (
        <div className="mt-3">
          <SecondaryButton size="sm" onClick={reveal}>
            {t('steps.showAnswer')}
          </SecondaryButton>
        </div>
      )}
    </div>
  );
}

export function BoardMoveStep({ step, api }) {
  const { t } = useI18n();
  const boardStrings = useBoardStrings();
  const accepted = useMemo(
    () => new Set([...(step.solution || []), ...(step.accepted || [])].map(uci => uci.toLowerCase())),
    [step.solution, step.accepted],
  );
  const hasSolution = (step.solution || []).length > 0;
  const [finished, setFinished] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const { hostRef, boardRef } = useExerciseBoard({
    fen: step.fen,
    strings: boardStrings,
    onMove: ({ uci, move }) => {
      if (finished) return;
      const ok = step.type === 'explore-piece' || accepted.has(uci.toLowerCase());
      if (ok) {
        boardRef.current?.lock();
        boardRef.current?.highlightIndex(move.to, 'success');
        setFinished(true);
        api.record(true);
        setFeedback({
          tone: 'success',
          message: t(step.type === 'explore-piece' ? 'steps.moveGood' : 'steps.moveCorrect'),
          explanation: step.explanation,
        });
        api.done(true);
        return;
      }
      api.record(false);
      boardRef.current?.highlightIndex(move.to, 'error');
      setFeedback({
        tone: 'warning',
        message: t('steps.moveWrong'),
        explanation: step.hint ? t('steps.moveHint', { hint: step.hint }) : step.explanation,
      });
      setTimeout(() => {
        if (!boardRef.current) return;
        boardRef.current.reset(step.fen);
        boardRef.current.clearHighlights();
      }, 900);
    },
  });

  const hint = () => {
    if (finished || !hasSolution) return;
    boardRef.current?.showSolutionArrow(step.solution[0], 'hint');
    setFeedback({
      tone: 'info',
      message: step.hint || t('steps.moveHintDefault'),
    });
  };

  const reveal = () => {
    if (finished) return;
    setFinished(true);
    api.reveal();
    if (hasSolution) boardRef.current?.showSolutionArrow(step.solution[0], 'hint');
    setFeedback({
      tone: 'warning',
      message: hasSolution ? t('steps.moveSolution', { line: step.solution.join(' ') }) : t('steps.moveAnyOk'),
      explanation: step.explanation,
    });
    api.done(false);
  };

  return (
    <div>
      <h3 className="text-lg font-bold">{t(step.type === 'explore-piece' ? 'steps.exploreTitle' : 'steps.moveTitle')}</h3>
      <p className="mt-2 text-sm font-medium">{step.prompt}</p>
      <div ref={hostRef} className="mt-4 flex justify-center" />
      <FeedbackBox feedback={feedback} />
      {!finished && (
        <ButtonGroup className="mt-3">
          {hasSolution && (
            <SecondaryButton size="sm" onClick={hint}>
              {t('steps.hintButton')}
            </SecondaryButton>
          )}
          <SecondaryButton size="sm" onClick={reveal}>
            {t('steps.solutionButton')}
          </SecondaryButton>
        </ButtonGroup>
      )}
    </div>
  );
}

export function OrderStep({ step, api, seed }) {
  const { t } = useI18n();
  const shuffled = useMemo(() => stableShuffle(step.items, seed), [step.items, seed]);
  const [chosen, setChosen] = useState([]);
  const [attempts, setAttempts] = useState(0);
  const [finished, setFinished] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const pick = item => {
    if (finished) return;
    const next = [...chosen, item];
    setChosen(next);
    if (next.length !== step.items.length) return;
    const ok = next.every((value, i) => value === step.items[i]);
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    if (ok) {
      setFinished(true);
      api.record(true);
      setFeedback({ tone: 'success', message: t('steps.orderCorrect'), explanation: step.explanation });
      api.done(true);
    } else if (nextAttempts >= 2) {
      setFinished(true);
      setRevealed(true);
      api.record(false);
      setFeedback({ tone: 'warning', message: t('steps.orderReveal'), explanation: step.explanation });
      api.done(false);
    } else {
      api.record(false);
      setFeedback({ tone: 'warning', message: t('steps.orderWrong') });
      setChosen([]);
    }
  };

  const reveal = () => {
    if (finished) return;
    setFinished(true);
    setRevealed(true);
    api.reveal();
    setFeedback({ tone: 'warning', message: t('steps.orderReveal'), explanation: step.explanation });
    api.done(false);
  };

  const shown = revealed ? step.items : chosen;
  const pool = revealed ? [] : shuffled.filter(item => !chosen.includes(item));

  return (
    <div>
      <h3 className="text-lg font-bold">{t('steps.orderTitle')}</h3>
      <p className="mt-2 text-sm font-medium">{step.question}</p>
      <div className="mt-3 grid gap-1.5">
        {shown.map((item, i) => (
          <div key={`${item}-${i}`} className="flex items-center gap-2 rounded-lg border border-accent/50 bg-surface px-3 py-2 text-sm">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent/20 text-xs font-bold">{i + 1}</span>
            <span>{item}</span>
          </div>
        ))}
        {shown.length === 0 && <p className="text-xs text-muted">{t('steps.orderEmpty')}</p>}
      </div>
      <div className="mt-2 grid gap-1.5">
        {pool.map(item => (
          <button
            key={item}
            type="button"
            onClick={() => pick(item)}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-left text-sm transition-colors hover:border-accent"
          >
            {item}
          </button>
        ))}
      </div>
      <FeedbackBox feedback={feedback} />
      {!finished && (
        <ButtonGroup className="mt-3">
          <SecondaryButton size="sm" onClick={() => setChosen([])}>
            {t('steps.orderReset')}
          </SecondaryButton>
          <SecondaryButton size="sm" onClick={reveal}>
            {t('steps.showAnswer')}
          </SecondaryButton>
        </ButtonGroup>
      )}
    </div>
  );
}

export function UnsupportedStep({ api }) {
  const { t } = useI18n();
  return (
    <div>
      <p className="text-sm text-muted">{t('steps.unsupported')}</p>
      <div className="mt-3">
        <SecondaryButton
          size="sm"
          onClick={() => {
            api.reveal();
            api.done(false);
          }}
        >
          {t('steps.skip')}
        </SecondaryButton>
      </div>
    </div>
  );
}

function FeedbackBox({ feedback }) {
  if (!feedback) return null;
  return (
    <div className="mt-3" role="status" aria-live="polite">
      <Banner tone={feedback.tone}>
        <strong>{feedback.message}</strong>
        {feedback.explanation ? <span> {feedback.explanation}</span> : null}
      </Banner>
    </div>
  );
}

function stableShuffle(items, seed) {
  let hash = 2166136261;
  for (const ch of String(seed)) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const copy = items.map((item, index) => {
    let h = (hash ^ (index + 1)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 1 | h);
    h ^= h + Math.imul(h ^ (h >>> 7), 61 | h);
    return { item, key: (h ^ (h >>> 14)) >>> 0 };
  });
  copy.sort((a, b) => a.key - b.key);
  return copy.map(x => x.item);
}
