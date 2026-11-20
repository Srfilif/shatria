/**
 * LessonComplete.jsx — Lesson completion report: first-try score, earned XP,
 * streak, achievements and the next step on the path.
 */

import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Btn, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Tag } from '../../shared/ui/feedback.jsx';
import { nextLesson } from '../../platform/gamification.js';

export default function LessonComplete({ finished, levels, onExit, onSelectLesson }) {
  const { profile } = useLab();
  const { t } = useI18n();
  const { lesson, score, outcome } = finished;
  const summary = profile.getSummary();
  const nextTarget = nextLesson(levels, profile.state.lessons);

  return (
    <Panel>
      <div className="mx-auto max-w-xl py-4 text-center">
        <div className="text-5xl" aria-hidden="true">
          🎉
        </div>
        <h2 className="mt-2 text-2xl font-extrabold">{t('lesson.completeTitle')}</h2>
        <p className="mt-1 text-sm text-muted">{lesson.title}</p>
        <div className="mt-4 grid grid-cols-3 gap-3">
          <CompletionStat value={`${Math.round(score * 100)}%`} label={t('lesson.firstTry')} />
          <CompletionStat value={`+${outcome.xp} XP`} label={t('lesson.earned')} />
          <CompletionStat value={String(summary.streak)} label={t('lesson.streak')} />
        </div>
        {outcome.achievements?.length ? (
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            <span className="text-sm">{t('lesson.achievement')}</span>
            {outcome.achievements.map(achievement => (
              <Tag key={achievement.id} tone="xp">
                {achievement.icon} {t(`achievements.${achievement.id}.title`)} (+{achievement.xp} XP)
              </Tag>
            ))}
          </div>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Btn onClick={() => onSelectLesson(nextTarget.lesson.id)}>{t('lesson.continueLearning')}</Btn>
          <SecondaryButton onClick={onExit}>{t('lesson.backToPath')}</SecondaryButton>
        </div>
      </div>
    </Panel>
  );
}

function CompletionStat({ value, label }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-3">
      <p className="text-lg font-extrabold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
