/**
 * OverviewTab.jsx — Stat grid, continue-learning card, recent activity and a
 * missions preview.
 */

import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { practiceMessage } from '../../shared/i18n/practice.js';
import { Panel, StatCard } from '../../shared/ui/cards.jsx';
import { Btn, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { EmptyStateCard, Progress, Tag } from '../../shared/ui/feedback.jsx';
import { Grid2, Stack, StatGrid } from '../../shared/ui/layout.jsx';
import { HistoryList, HistoryRow } from '../../shared/ui/lists.jsx';
import MissionGrid from './MissionGrid.jsx';

export default function OverviewTab({ onChanged, onMissions }) {
  const { lab, profile } = useLab();
  const { t, relativeTime, formatPercent } = useI18n();
  const summary = profile.getSummary();
  const recommendation = profile.getRecommendation(lab.levels());
  const practice = practiceMessage(recommendation.practice, Object.keys(profile.state.tactics.failed).length);

  return (
    <Stack>
      <StatGrid>
        <StatCard
          label={t('profile.games')}
          value={summary.gamesPlayed}
          sub={t('profile.gamesSub', { w: summary.wins, l: summary.losses, d: summary.draws })}
        />
        <StatCard label={t('profile.winRate')} value={formatPercent(summary.winRate)} sub={t('profile.winRateSub')} />
        <StatCard
          label={t('profile.avgAccuracy')}
          value={summary.accuracy != null ? `${summary.accuracy.toFixed(1)}%` : '—'}
          sub={t('profile.avgAccuracySub')}
        />
        <StatCard
          label={t('profile.tacticsSolved')}
          value={summary.tacticsSolved}
          sub={t('profile.tacticsSolvedSub', { rating: summary.tacticsRating })}
        />
        <StatCard
          label={t('profile.bestStreak')}
          value={t('profile.bestStreakValue', { count: summary.bestStreak })}
          sub={t('profile.bestStreakSub', { current: summary.streak })}
        />
        <StatCard
          label={t('profile.dailyGoalStat')}
          value={`${summary.dailyXp}/${summary.dailyGoalXp}`}
          sub={t('profile.dailyGoalStatSub')}
        />
      </StatGrid>

      <Grid2>
        <Panel title={t('profile.continueTitle')}>
          <Progress
            value={summary.level.progress}
            label={t('profile.levelLabel', { level: summary.level.level })}
            valueText={t('profile.levelXp', { into: summary.level.xpIntoLevel, forNext: summary.level.xpForNext })}
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-bold">{recommendation.next.lesson.title}</p>
              <p className="text-sm text-muted">{recommendation.next.lesson.summary}</p>
            </div>
            <Btn
              onClick={() => {
                lab.academyFocusLessonId = recommendation.next.lesson.id;
                lab.navigate('academy');
              }}
            >
              {t(recommendation.next.review ? 'profile.review' : 'profile.continue')}
            </Btn>
          </div>
          {practice && (
            <p className="mt-2 text-sm text-muted">
              <strong className="text-foreground">{t('profile.practiceLabel')} </strong>
              {t(practice.key, { count: practice.count })}
            </p>
          )}
        </Panel>

        <Panel title={t('profile.activity')}>
          {summary.activity.length ? (
            <HistoryList>
              {summary.activity.slice(0, 7).map((item, index) => (
                <HistoryRow
                  key={`${item.at}-${index}`}
                  icon={<Tag tone="xp">+{item.xp}</Tag>}
                  title={item.label}
                  sub={relativeTime(item.at)}
                />
              ))}
            </HistoryList>
          ) : (
            <EmptyStateCard icon="🌱" title={t('profile.noActivityTitle')} text={t('profile.noActivityText')} />
          )}
        </Panel>
      </Grid2>

      <Panel
        title={t('profile.missionsPreview')}
        actions={
          <SecondaryButton size="sm" onClick={onMissions}>
            {t('profile.seeAllMissions')}
          </SecondaryButton>
        }
      >
        <MissionGrid missions={profile.getMissions().slice(0, 3)} onChanged={onChanged} />
      </Panel>
    </Stack>
  );
}
