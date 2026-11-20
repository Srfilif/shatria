/**
 * AchievementsTab.jsx — Earned and locked achievements.
 */

import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Tag, TagRow } from '../../shared/ui/feedback.jsx';

export default function AchievementsTab() {
  const { profile } = useLab();
  const { t, formatDate } = useI18n();
  const { views, total } = profile.getAchievements();

  return (
    <>
      <p className="mb-3 text-sm text-muted">{t('profile.achievementsIntro', { total, count: views.length })}</p>
      <div className="grid gap-3 md:grid-cols-2">
        {views.map(achievement => (
          <div
            key={achievement.id}
            className={`flex items-start gap-3 rounded-xl border border-border bg-surface p-3.5 ${
              achievement.earned ? 'border-success/40' : 'opacity-80'
            }`}
          >
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface-secondary text-2xl" aria-hidden="true">
              {achievement.earned ? achievement.icon : '🔒'}
            </div>
            <div className="min-w-0">
              <p className="font-bold">{t(`achievements.${achievement.id}.title`)}</p>
              <p className="text-sm text-muted">{t(`achievements.${achievement.id}.description`)}</p>
              <TagRow className="mt-1.5">
                <Tag tone="xp">{t('profile.achievementXp', { xp: achievement.xp })}</Tag>
                {achievement.earned ? (
                  <Tag tone="success">{t('profile.earnedOn', { date: formatDate(achievement.earnedAt) })}</Tag>
                ) : (
                  <Tag tone="muted">{t('profile.locked')}</Tag>
                )}
              </TagRow>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
