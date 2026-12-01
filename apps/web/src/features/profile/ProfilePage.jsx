/**
 * ProfilePage.jsx — Learner profile shell: identity header + tab navigation.
 *
 * Each tab owns its own module; everything shown is derived from the
 * persisted ProfileStore, with honest empty states when there is no data.
 */

import { Tabs } from '@heroui/react';
import { useReducer, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { LevelRing, Panel } from '../../shared/ui/cards.jsx';
import { SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Tag, TagRow } from '../../shared/ui/feedback.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';
import OverviewTab from './OverviewTab.jsx';
import AchievementsTab from './AchievementsTab.jsx';
import MissionsTab from './MissionsTab.jsx';
import HistoryTab from './HistoryTab.jsx';
import SettingsTab from './SettingsTab.jsx';
import AccountTab from './AccountTab.jsx';

export default function ProfilePage() {
  const { lab, profile } = useLab();
  const { t, formatDate } = useI18n();
  const [tab, setTab] = useState(lab.profileTab || 'overview');
  const [, forceUpdate] = useReducer(value => value + 1, 0);
  const summary = profile.getSummary();

  const selectTab = id => {
    setTab(id);
    lab.profileTab = id;
  };

  return (
    <Stack>
      <PageHeader
        title={t('profile.title')}
        subtitle={t('profile.subtitle')}
        actions={<SecondaryButton size="sm" onClick={() => selectTab('settings')}>{t('profile.settingsBtn')}</SecondaryButton>}
      />

      <Panel>
        <div className="flex flex-wrap items-center gap-5">
          <div className="grid h-20 w-20 shrink-0 place-items-center rounded-3xl border border-border bg-surface-secondary text-4xl" aria-hidden="true">
            {summary.avatar}
          </div>
          <div className="min-w-0 flex-1 basis-56">
            <h2 className="text-xl font-extrabold">{summary.name}</h2>
            <p className="text-sm text-muted">
              {t('profile.levelLine', { level: summary.level.level, xp: summary.xp, date: formatDate(profile.state.user.joinedAt) })}
            </p>
            <TagRow className="mt-2">
              <Tag tone="warn">{t('profile.streakTag', { count: summary.streak })}</Tag>
              <Tag tone="rating">{t('profile.tacticsTag', { rating: summary.tacticsRating })}</Tag>
              <Tag tone="xp">{t('profile.lessonsTag', { count: summary.lessonsCompleted })}</Tag>
              {summary.achievements ? <Tag tone="success">{t('profile.achievementsTag', { count: summary.achievements })}</Tag> : null}
            </TagRow>
          </div>
          <div className="flex flex-col items-center gap-1">
            <LevelRing progress={summary.level.progress} level={summary.level.level} size={110} />
            <p className="text-xs text-muted">
              {t('profile.levelProgress', {
                into: summary.level.xpIntoLevel,
                forNext: summary.level.xpForNext,
                next: summary.level.level + 1,
              })}
            </p>
          </div>
        </div>
      </Panel>

      <Tabs selectedKey={tab} onSelectionChange={selectTab} variant="secondary">
        <Tabs.List aria-label={t('profile.tabsLabel')}>
          <Tabs.Tab id="overview">{t('profile.tabs.overview')}</Tabs.Tab>
          <Tabs.Tab id="achievements">{t('profile.tabs.achievements', { count: summary.achievements })}</Tabs.Tab>
          <Tabs.Tab id="missions">{t('profile.tabs.missions')}</Tabs.Tab>
          <Tabs.Tab id="history">{t('profile.tabs.history')}</Tabs.Tab>
          <Tabs.Tab id="account">{t('profile.tabs.account')}</Tabs.Tab>
          <Tabs.Tab id="settings">{t('profile.tabs.settings')}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel id="overview">
          <OverviewTab onChanged={forceUpdate} onMissions={() => selectTab('missions')} />
        </Tabs.Panel>
        <Tabs.Panel id="achievements">
          <AchievementsTab />
        </Tabs.Panel>
        <Tabs.Panel id="missions">
          <MissionsTab onChanged={forceUpdate} />
        </Tabs.Panel>
        <Tabs.Panel id="history">
          <HistoryTab />
        </Tabs.Panel>
        <Tabs.Panel id="account">
          <AccountTab />
        </Tabs.Panel>
        <Tabs.Panel id="settings">
          <SettingsTab onChanged={forceUpdate} onReset={() => selectTab('overview')} />
        </Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
