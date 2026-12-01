/**
 * LessonPlayer.jsx — Interactive lesson runner.
 *
 * Owns the per-lesson state machine (step → … → completion) and the scoring
 * contract: only first-try correct answers count, revealed answers never do.
 */

import { useMemo, useRef, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Btn, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Progress, Tag } from '../../shared/ui/feedback.jsx';
import { Stack } from '../../shared/ui/layout.jsx';
import { BoardMoveStep, ChoiceStep, OrderStep, ReadStep, SquareStep, UnsupportedStep } from './lessonSteps.jsx';
import LessonComplete from './LessonComplete.jsx';

export default function LessonPlayer({ levels, lesson, level, onExit, onSelectLesson }) {
  const { profile, lab } = useLab();
  const { confirm, toast } = useFeedback();
  const auth = useAuth();
  const { t } = useI18n();
  const [stepIndex, setStepIndex] = useState(0);
  const [stepDone, setStepDone] = useState(false);
  const [results, setResults] = useState({});
  const [finished, setFinished] = useState(null);
  // Ref, not state: reveal() and done() often fire in the same tick, and the
  // score must see the reveal even before a re-render happens.
  const revealedRef = useRef(false);

  const step = lesson.steps[stepIndex];
  const stepKey = `${lesson.id}:${stepIndex}`;
  const progress = stepIndex / lesson.steps.length;

  const api = useMemo(
    () => ({
      record: ok => {
        const outcome = profile.recordExercise(stepKey, ok);
        // Mirror every answer on the account. The API awards XP only for the
        // first correct answer; guests get a no-op.
        auth.recordExercise({ exerciseKey: stepKey, correct: Boolean(ok) });
        return outcome;
      },
      reveal: () => {
        revealedRef.current = true;
      },
      done: ok => {
        setResults(previous => ({ ...previous, [stepIndex]: { correct: Boolean(ok) && !revealedRef.current } }));
        setStepDone(true);
      },
    }),
    [auth, profile, stepKey, stepIndex],
  );

  if (finished) {
    return <LessonComplete finished={finished} levels={levels} onExit={onExit} onSelectLesson={onSelectLesson} />;
  }

  const isLast = stepIndex >= lesson.steps.length - 1;

  const advance = () => {
    setStepIndex(index => index + 1);
    setStepDone(false);
    revealedRef.current = false;
  };

  const finish = () => {
    const gradable = lesson.steps.map((item, i) => (item.type === 'read' ? null : i)).filter(i => i != null);
    const correct = gradable.filter(i => results[i]?.correct).length;
    const score = gradable.length ? correct / gradable.length : 1;
    const outcome = profile.completeLesson({ ...lesson, levelId: level.id }, { score });
    setFinished({ lesson, level, score, outcome });
    lab.refresh();
    // Mirror the result on the account: the API decides the coins and keeps
    // first-completion semantics. Guests get null and keep local progress.
    auth.recordLesson({ lessonId: lesson.id, title: lesson.title, levelId: level.id, score })
      .then(event => {
        if (event?.coins) toast(t('auth.savedCoins', { coins: event.coins }), 'success');
      });
  };

  const back = async () => {
    if (stepIndex > 0) {
      const ok = await confirm({
        title: t('lesson.leaveTitle'),
        message: t('lesson.leaveText'),
        confirmLabel: t('lesson.leaveConfirm'),
      });
      if (!ok) return;
    }
    onExit();
  };

  return (
    <Stack>
      <div className="flex flex-wrap items-center gap-3">
        <SecondaryButton size="sm" onClick={back}>
          {t('lesson.back')}
        </SecondaryButton>
        <p className="min-w-0 flex-1 truncate text-xs text-muted">
          {t('lesson.crumb', { level: level.id, title: level.title })} <span className="mx-1">/</span>{' '}
          {lesson.unitTitle || level.units[0]?.title || ''}
        </p>
        <Tag tone="xp">{t('lesson.xpTag', { count: lesson.xp })}</Tag>
      </div>

      <Progress
        value={progress}
        label={t('lesson.stepOf', { current: stepIndex + 1, total: lesson.steps.length })}
        valueText={`${Math.round(progress * 100)}%`}
      />

      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">{lesson.title}</h2>
        <p className="mt-1 text-sm text-muted">{lesson.summary}</p>
        {lesson.objectives?.length ? (
          <ul className="mt-2 list-inside list-disc text-sm text-muted">
            {lesson.objectives.map(objective => (
              <li key={objective}>{objective}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <Panel>
        <StepView key={stepKey} step={step} api={api} seed={`${lesson.id}${stepIndex}`} isLast={isLast} onAdvance={advance} onFinish={finish} />
        {stepDone && step.type !== 'read' && (
          <div className="mt-4">
            <Btn onClick={isLast ? finish : advance}>{t(isLast ? 'lesson.finish' : 'lesson.continue')}</Btn>
          </div>
        )}
      </Panel>
    </Stack>
  );
}

function StepView({ step, api, seed, isLast, onAdvance, onFinish }) {
  switch (step.type) {
    case 'read':
      return <ReadStep step={step} isLast={isLast} onAdvance={onAdvance} onFinish={onFinish} />;
    case 'multiple-choice':
    case 'true-false':
      return <ChoiceStep step={step} api={api} />;
    case 'square':
      return <SquareStep step={step} api={api} />;
    case 'board-move':
    case 'explore-piece':
      return <BoardMoveStep step={step} api={api} />;
    case 'order':
      return <OrderStep step={step} api={api} seed={seed} />;
    default:
      return <UnsupportedStep api={api} />;
  }
}


