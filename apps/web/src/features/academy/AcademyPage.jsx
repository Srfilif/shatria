/**
 * AcademyPage.jsx — Chess Academy path and interactive lesson player.
 *
 * Lessons are real data (curriculum.js, authored in Spanish). Exercises are
 * played on the real engine. Progress is persisted by ProfileStore. No
 * simulated completion.
 */

import { useEffect, useState } from 'react';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { LevelRing, Panel } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Progress, Tag } from '../../shared/ui/feedback.jsx';
import { Stack } from '../../shared/ui/layout.jsx';
import { LEVELS, allCurriculumLessons } from '../../academy/curriculum.js';
import { levelCompletion, levelUnlocked, lessonUnlocked } from '../../platform/gamification.js';
import { withCustomLessons } from '../../platform/contentStore.js';
import LessonPlayer from './LessonPlayer.jsx';

export default function AcademyPage() {
  const { lab, profile } = useLab();
  const { t } = useI18n();
  const levels = withCustomLessons(LEVELS, lab.contentStore.publishedLessons());
  const completed = profile.state.lessons;
  const [lessonId, setLessonId] = useState(null);

  useEffect(() => {
    if (!lab.academyFocusLessonId) return;
    const target = allCurriculumLessons(levels).find(lesson => lesson.id === lab.academyFocusLessonId);
    lab.academyFocusLessonId = null;
    if (target) setLessonId(target.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lab]);

  if (lessonId) {
    const lesson = allCurriculumLessons(levels).find(item => item.id === lessonId);
    const level = levels.find(item => item.id === lesson?.levelId);
    if (lesson && level) {
      // key: a new lesson must start from scratch (step 0, not the previous lesson's completion screen).
      return <LessonPlayer key={lesson.id} levels={levels} lesson={lesson} level={level} onExit={() => setLessonId(null)} onSelectLesson={setLessonId} />;
    }
  }

  const summary = profile.getSummary();
  const recommendation = profile.getRecommendation(levels);
  const next = recommendation.next;
  const total = allCurriculumLessons(levels).length;
  const done = Object.keys(completed).length;

  return (
    <Stack>
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="min-w-0 flex-1 basis-72">
            <p className="text-xs font-bold tracking-widest text-muted uppercase">{t('academy.eyebrow')}</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">{t('academy.title')}</h2>
            <p className="mt-1 text-sm text-muted">{t('academy.subtitle', { total })}</p>
            <ButtonGroup className="mt-3">
              <Btn onClick={() => setLessonId(next.lesson.id)}>
                {t('academy.continueLesson', {
                  mode: t(next.review ? 'academy.review' : 'academy.continue'),
                  title: next.lesson.title,
                })}
              </Btn>
              <SecondaryButton onClick={() => lab.navigate('profile')}>{t('academy.myProfile')}</SecondaryButton>
            </ButtonGroup>
          </div>
          <div className="flex items-center gap-4">
            <LevelRing progress={summary.level.progress} level={summary.level.level} size={102} />
            <div className="flex flex-col gap-1 text-sm">
              <HeroMini value={`${done}/${total}`} label={t('academy.minis.lessons')} />
              <HeroMini value={String(summary.streak)} label={t('academy.minis.streak')} />
              <HeroMini value={String(summary.tacticsRating)} label={t('academy.minis.rating')} />
            </div>
          </div>
        </div>
      </Panel>

      {levels.map((level, li) => (
        <LevelCard key={level.id} levels={levels} level={level} levelIndex={li} completed={completed} onOpen={setLessonId} />
      ))}

      <Panel title={t('academy.howTitle')}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="max-w-xl text-sm text-muted">{t('academy.howText')}</p>
          <ButtonGroup>
            <SecondaryButton size="sm" onClick={() => lab.navigate('tactics')}>
              {t('academy.goTactics')}
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => lab.navigate('chess')}>
              {t('academy.goPlay')}
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => lab.navigate('analysis')}>
              {t('academy.goAnalysis')}
            </SecondaryButton>
          </ButtonGroup>
        </div>
      </Panel>
    </Stack>
  );
}

function LevelCard({ levels, level, levelIndex, completed, onOpen }) {
  const { t } = useI18n();
  const { toast } = useFeedback();
  const unlocked = levelUnlocked(levels, levelIndex, completed);
  const completion = levelCompletion(level, completed);
  const lessonCount = level.units.reduce((n, u) => n + u.lessons.length, 0);
  const xpTotal = level.units.reduce((n, u) => n + u.lessons.reduce((m, l) => m + (l.xp || 0), 0), 0);

  let flatIndex = 0;
  const flatLessons = level.units.flatMap(unit => unit.lessons);
  const previousLevel = levels[levelIndex - 1];

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-4">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-surface-secondary text-2xl" aria-hidden="true">
          {level.icon || '♟'}
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-[11px] font-bold tracking-widest text-muted uppercase">{t('academy.levelKicker', { id: level.id })}</p>
          <h3 className="text-lg font-extrabold">{level.title}</h3>
          <p className="text-sm text-muted">{level.subtitle}</p>
        </div>
        <div className="w-48">
          {unlocked ? (
            <Progress value={completion} valueText={`${Math.round(completion * 100)}%`} />
          ) : (
            <Tag tone="muted">{t('academy.locked')}</Tag>
          )}
          <p className="mt-1 text-xs text-muted">{t('academy.lessonsXp', { count: lessonCount, xp: xpTotal })}</p>
        </div>
      </div>

      {!unlocked && <p className="mt-2 text-sm text-muted">{t('academy.lockNote')}</p>}

      {level.units.map(unit => (
        <div key={unit.title} className="mt-4">
          <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
            <h4 className="font-bold">{unit.title}</h4>
            {unit.description ? <span className="text-sm text-muted">{unit.description}</span> : null}
          </div>
          <div className="grid gap-2">
            {unit.lessons.map(lesson => {
              const index = flatIndex++;
              const doneLesson = Boolean(completed[lesson.id]);
              const isOpen = unlocked && lessonUnlocked(level, index, completed);
              const status = doneLesson ? 'done' : isOpen ? 'open' : 'locked';
              return (
                <button
                  key={lesson.id}
                  type="button"
                  // aria-disabled (not disabled): a locked lesson still answers the click and says why.
                  aria-disabled={!isOpen}
                  title={isOpen ? t('academy.openLesson', { title: lesson.title }) : t('academy.lockedLesson')}
                  onClick={() => {
                    if (isOpen) {
                      onOpen(lesson.id);
                    } else if (!unlocked) {
                      toast(t('academy.lockedLevelHint', { level: previousLevel?.title ?? '' }), 'info');
                    } else {
                      toast(t('academy.lockedLessonHint', { title: flatLessons[index - 1]?.title ?? '' }), 'info');
                    }
                  }}
                  className={`flex items-center gap-3 rounded-xl border border-border bg-surface p-3 text-left transition-colors ${
                    isOpen ? 'hover:border-accent' : 'cursor-not-allowed opacity-70'
                  } ${status === 'done' ? 'border-l-4 border-l-success' : status === 'open' ? 'border-l-4 border-l-accent' : ''}`}
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-secondary text-lg" aria-hidden="true">
                    {doneLesson ? '✓' : status === 'locked' ? '🔒' : lesson.steps?.some(s => s.type === 'board-move') ? '♟' : '📘'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{lesson.title}</span>
                    <span className="block truncate text-xs text-muted">{lesson.summary}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <Tag tone="xp">{t('academy.xpTag', { count: lesson.xp || 40 })}</Tag>
                      <span>· {t('academy.stepsCount', { count: lesson.steps.length })}</span>
                      {lesson.levelId > 8 ? <span>{t('academy.customSuffix')}</span> : null}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-bold text-accent">
                    {doneLesson ? t('academy.review') : isOpen ? t('academy.start') : t('academy.lockedTag')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </Panel>
  );
}

function HeroMini({ value, label }) {
  return (
    <p>
      <strong className="mr-1.5">{value}</strong>
      <span className="text-xs text-muted">{label}</span>
    </p>
  );
}
