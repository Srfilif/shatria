/**
 * OverviewPanel.jsx — Server numbers for the staff panel.
 *
 * Everything here is counted by the API; the browser never guesses totals.
 */

import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel, StatCard } from '../../shared/ui/cards.jsx';
import { Btn, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Banner, EmptyStateCard, LoadingState } from '../../shared/ui/feedback.jsx';
import { HistoryList, HistoryRow } from '../../shared/ui/lists.jsx';
import { Stack } from '../../shared/ui/layout.jsx';
import { auditLabel } from './auditLabel.js';

export default function OverviewPanel({ onOpenUsers }) {
  const { t, relativeTime } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api.admin.overview());
    } catch (err) {
      setError(err?.message || 'The request failed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <LoadingState label={t('admin.loadingOverview')} />;

  return (
    <Stack>
      {error ? (
        <Banner tone="danger" title={t('admin.loadFailed')}>
          {error}
        </Banner>
      ) : null}

      {data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <StatCard label={t('admin.ovUsers')} value={data.users} sub={t('admin.ovNewUsers', { count: data.newUsers })} />
            <StatCard label={t('admin.ovAdmins')} value={data.admins} sub={t('admin.ovAdminsSub')} />
            <StatCard label={t('admin.ovDisabled')} value={data.disabled} sub={t('admin.ovDisabledSub')} />
            <StatCard label={t('admin.ovSessions')} value={data.activeSessions} sub={t('admin.ovSessionsSub')} />
            <StatCard label={t('admin.ovGames')} value={data.games} sub={t('admin.ovGamesSub')} />
            <StatCard label={t('admin.ovRooms')} value={data.openRooms} sub={t('admin.ovRoomsSub')} />
          </div>

          <Panel
            title={t('admin.ovRecent')}
            actions={
              <Btn size="sm" onClick={onOpenUsers}>
                {t('admin.ovOpenUsers')}
              </Btn>
            }
          >
            {data.recentAudit.length ? (
              <HistoryList>
                {data.recentAudit.map(entry => (
                  <HistoryRow
                    key={entry.id}
                    icon={<span aria-hidden="true">🛠️</span>}
                    title={auditLabel(t, entry.action)}
                    sub={`${entry.actorEmail}${entry.targetEmail ? ` → ${entry.targetEmail}` : ''} · ${relativeTime(entry.at)}`}
                  />
                ))}
              </HistoryList>
            ) : (
              <EmptyStateCard icon="🗒️" title={t('admin.ovEmptyTitle')} text={t('admin.ovEmptyText')} />
            )}
          </Panel>

          <div>
            <SecondaryButton size="sm" onClick={load}>
              {t('admin.reload')}
            </SecondaryButton>
          </div>
        </>
      ) : null}
    </Stack>
  );
}
