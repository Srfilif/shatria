/**
 * DashboardPage.jsx — Learner home.
 *
 * One screen that answers: what should I do now, how am I doing, and what is
 * the AI lab doing? All learner numbers come from the persisted profile.
 */

import { useReducer, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { practiceMessage } from '../../shared/i18n/practice.js';
import { useInterval } from '../../shared/hooks/timers.js';
import { LevelRing, MetricCard, Panel } from '../../shared/ui/cards.jsx';
import { EmptyStateCard, Progress, Tag, TagRow } from '../../shared/ui/feedback.jsx';
import { HistoryList, HistoryRow, MissionCard } from '../../shared/ui/lists.jsx';
import { Grid2, Grid3, Stack } from '../../shared/ui/layout.jsx';
import { Btn, ButtonGroup, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { dailyPuzzle } from '../../platform/tactics.js';
import { localizePuzzle } from '../../shared/i18n/content.js';
import { dayKey } from '../../platform/profile.js';
import { allCurriculumLessons } from '../../academy/curriculum.js';

export default function DashboardPage() {
  const { lab, profile } = useLab();
  const { toast } = useFeedback();
  const { t, locale, relativeTime } = useI18n();
  const [, rerender] = useReducer(value => value + 1, 0);
  const [trainer, setTrainer] = useState(() => lab.trainer.snapshot());

  useInterval(() => {
    if (!lab.trainer.isBusy) return;
    setTrainer(lab.trainer.snapshot());
  }, 1000);

  const summary = profile.getSummary();
  const levels = lab.levels();
  const recommendation = profile.getRecommendation(levels);
  const daily = localizePuzzle(dailyPuzzle(dayKey(new Date())), locale);
  const dailySolved = Boolean(profile.state.tactics.solvedIds[daily.id]);
  const missions = profile.getMissions();
  const totalLessons = allCurriculumLessons(levels).length;
  const hour = new Date().getHours();
  const greeting = t(hour < 12 ? 'dashboard.greeting.morning' : hour < 19 ? 'dashboard.greeting.afternoon' : 'dashboard.greeting.evening');
  const practice = practiceMessage(recommendation.practice, Object.keys(profile.state.tactics.failed).length);

  const openLesson = lessonId => {
    lab.academyFocusLessonId = lessonId;
    lab.navigate('academy');
  };
  const openPuzzle = puzzleId => {
    lab.tacticsFocusPuzzleId = puzzleId;
    lab.navigate('tactics');
  };

  const claim = missionId => {
    const result = profile.claimMission(missionId);
    if (!result.ok) {
      toast(t(`missions.reasons.${result.reasonKey || 'incomplete'}`), 'warn');
      return;
    }
    toast(t('dashboard.claimed', { xp: result.xp }), 'success');
    rerender();
  };

  return (
    <Stack>
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="min-w-0 flex-1 basis-64">
            <p className="text-xs font-bold tracking-widest text-muted uppercase">
              {t('dashboard.heroEyebrow', { greeting, name: summary.name })}
            </p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{t('dashboard.title')}</h1>
            <p className="mt-2 text-sm text-muted">
              {t('dashboard.statsLine', {
                lessons: summary.lessonsCompleted,
                total: totalLessons,
                tactics: summary.tacticsSolved,
                games: summary.gamesPlayed,
              })}
            </p>
            <ButtonGroup className="mt-4">
              <Btn onClick={() => openLesson(recommendation.next.lesson.id)}>
                {t('dashboard.continueLesson', {
                  mode: t(recommendation.next.review ? 'dashboard.review' : 'dashboard.continue'),
                  title: recommendation.next.lesson.title,
                })}
              </Btn>
              <SecondaryButton onClick={() => openPuzzle(daily.id)}>{t('dashboard.dailyCta')}</SecondaryButton>
              <SecondaryButton onClick={() => lab.navigate('chess')}>{t('dashboard.playCta')}</SecondaryButton>
            </ButtonGroup>
          </div>
          <div className="flex items-center gap-5">
            <LevelRing progress={summary.level.progress} level={summary.level.level} size={112} />
            <div className="flex flex-col gap-2">
              <HeroStat value={`🔥 ${summary.streak}`} label={t('dashboard.dayStreak')} />
              <HeroStat value={String(summary.xp)} label={t('dashboard.totalXp')} />
              <HeroStat value={String(summary.tacticsRating)} label={t('dashboard.tacticsRating')} />
            </div>
          </div>
        </div>
      </Panel>

      <Grid3>
        <Panel
          title={t('dashboard.today')}
          actions={
            summary.dailyProgress >= 1 ? (
              <Tag tone="success">{t('dashboard.goalReached')}</Tag>
            ) : (
              <Tag tone="muted">{t('dashboard.xpToGo', { count: summary.dailyGoalXp - summary.dailyXp })}</Tag>
            )
          }
        >
          <Progress
            value={summary.dailyProgress}
            label={t('dashboard.dailyGoal', { done: summary.dailyXp, goal: summary.dailyGoalXp })}
            valueText={`${Math.round(summary.dailyProgress * 100)}%`}
            tone={summary.dailyProgress >= 1 ? 'success' : 'accent'}
          />
          <div className="mt-3 grid grid-cols-4 gap-2 text-center">
            <Mini label={t('dashboard.minis.lessons')} value={profile.state.daily.lessons} />
            <Mini label={t('dashboard.minis.tactics')} value={profile.state.daily.tactics} />
            <Mini label={t('dashboard.minis.games')} value={profile.state.daily.games} />
            <Mini label={t('dashboard.minis.exercises')} value={profile.state.daily.exercises} />
          </div>
        </Panel>

        <Panel
          title={t('dashboard.puzzleTitle')}
          actions={dailySolved ? <Tag tone="success">{t('dashboard.puzzleSolved')}</Tag> : <Tag tone="xp">{t('dashboard.puzzleNew')}</Tag>}
        >
          <h3 className="text-base font-bold">{daily.title}</h3>
          <TagRow className="mt-2">
            <Tag tone="theme">{daily.themeLabel}</Tag>
            <Tag tone="rating">{daily.rating}</Tag>
          </TagRow>
          <div className="mt-3">
            <Btn size="sm" onClick={() => openPuzzle(daily.id)}>
              {t(dailySolved ? 'dashboard.puzzleReview' : 'dashboard.puzzleSolve')}
            </Btn>
          </div>
        </Panel>

        <Panel title={t('dashboard.streak')} actions={<Tag tone="warn">{t('dashboard.bestStreak', { count: summary.bestStreak })}</Tag>}>
          <p className="text-3xl font-extrabold">
            🔥 {summary.streak} <span className="text-base font-medium text-muted">{t('dashboard.days')}</span>
          </p>
          <p className="mt-2 text-sm text-muted">{t(summary.streak ? 'dashboard.streakAlive' : 'dashboard.streakStart')}</p>
        </Panel>
      </Grid3>

      <Panel
        title={t('dashboard.missions')}
        actions={<SecondaryButton size="sm" onClick={() => lab.navigate('profile')}>{t('dashboard.allMissions')}</SecondaryButton>}
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {missions.map(mission => (
            <MissionCard key={mission.id} mission={mission} onClaim={claim} />
          ))}
        </div>
      </Panel>

      <Grid2>
        <Panel title={t('dashboard.recommended')}>
          <div className="flex items-start gap-3">
            <span className="text-2xl" aria-hidden="true">
              {recommendation.next.review ? '🔁' : '📘'}
            </span>
            <div className="min-w-0">
              <p className="font-bold">{recommendation.next.lesson.title}</p>
              <p className="mt-0.5 text-sm text-muted">{recommendation.next.lesson.summary}</p>
              <TagRow className="mt-2">
                <Tag tone="theme">{t('dashboard.levelTag', { id: recommendation.next.level.id })}</Tag>
                <Tag tone="xp">{t('dashboard.xpTag', { count: recommendation.next.lesson.xp || 40 })}</Tag>
              </TagRow>
            </div>
          </div>
          {practice ? (
            <p className="mt-3 text-sm text-muted">
              <strong className="text-foreground">{t('dashboard.practiceLabel')} </strong>
              {t(practice.key, { count: practice.count })}
            </p>
          ) : null}
          <ButtonGroup className="mt-3">
            <SecondaryButton
              size="sm"
              onClick={() => {
                if (recommendation.practice?.kind === 'tactics') lab.navigate('tactics');
                else if (recommendation.practice?.kind === 'analysis') lab.navigate('analysis');
                else lab.navigate('chess');
              }}
            >
              {t('dashboard.go')}
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => lab.navigate('academy')}>
              {t('dashboard.quickAcademy')}
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => lab.navigate('analysis')}>
              {t('dashboard.quickAnalysis')}
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => lab.navigate('profile')}>
              {t('dashboard.quickProfile')}
            </SecondaryButton>
          </ButtonGroup>
        </Panel>

        <Panel title={t('dashboard.activity')}>
          {summary.activity.length ? (
            <HistoryList>
              {summary.activity.slice(0, 8).map((item, index) => (
                <HistoryRow
                  key={`${item.at}-${index}`}
                  icon={<Tag tone="xp">+{item.xp}</Tag>}
                  title={item.label}
                  sub={relativeTime(item.at)}
                />
              ))}
            </HistoryList>
          ) : (
            <EmptyStateCard icon="🌱" title={t('dashboard.noActivityTitle')} text={t('dashboard.noActivityText')} />
          )}
        </Panel>
      </Grid2>

      <Panel title={t('dashboard.labTitle')}>
        <p className="text-sm text-muted">{t('dashboard.labText')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <MetricCard label={t('dashboard.labAgent')} value={t('dashboard.labAgentValue')} />
          <MetricCard label={t('dashboard.labStatus')} value={lab.trainer.status.toUpperCase()} />
          <MetricCard label={t('dashboard.labEpisodes')} value={`${trainer.episode}/${trainer.totalEpisodes}`} />
          <MetricCard label={t('dashboard.labNetwork')} value={lab.agent.network.sizes.join(' → ')} />
        </div>
        <ButtonGroup className="mt-3">
          <SecondaryButton size="sm" onClick={() => lab.navigate('ai-lab')}>
            {t('dashboard.labOpen')}
          </SecondaryButton>
          <SecondaryButton size="sm" onClick={() => lab.navigate('training')}>
            {t('dashboard.labTraining')}
          </SecondaryButton>
        </ButtonGroup>
      </Panel>
    </Stack>
  );
}

function HeroStat({ value, label }) {
  return (
    <div>
      <p className="text-lg leading-tight font-extrabold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function Mini({ label, value }) {
  return (
    <div>
      <p className="font-extrabold">{String(value)}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
