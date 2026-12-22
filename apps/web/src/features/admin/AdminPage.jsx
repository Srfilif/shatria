/**
 * AdminPage.jsx — Staff panel shell: overview, accounts, content and audit.
 *
 * The route is already gated by role in App.jsx, and the API repeats the check
 * on every call (401 for a guest, 403 for a learner). This page only shows
 * what the server allows.
 */

import { useState } from 'react';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';
import OverviewPanel from './OverviewPanel.jsx';
import UsersPanel from './UsersPanel.jsx';
import ContentPanel from './ContentPanel.jsx';
import AuditPanel from './AuditPanel.jsx';

const TABS = ['overview', 'users', 'content', 'audit'];

export default function AdminPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState('overview');

  return (
    <Stack>
      <PageHeader title={t('admin.title')} subtitle={t('admin.subtitle')} />

      <div role="tablist" aria-label={t('admin.tabsLabel')} className="flex flex-wrap gap-1 rounded-xl border border-border p-1">
        {TABS.map(id => (
          <button
            key={id}
            id={`admin-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={`admin-panel-${id}`}
            onClick={() => setTab(id)}
            className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
              tab === id ? 'bg-accent/15 text-accent' : 'text-muted hover:text-foreground'
            }`}
          >
            {t(`admin.tab_${id}`)}
          </button>
        ))}
      </div>

      <div id={`admin-panel-${tab}`} role="tabpanel" aria-labelledby={`admin-tab-${tab}`}>
        {tab === 'overview' ? <OverviewPanel onOpenUsers={() => setTab('users')} /> : null}
        {tab === 'users' ? <UsersPanel /> : null}
        {tab === 'content' ? <ContentPanel /> : null}
        {tab === 'audit' ? <AuditPanel /> : null}
      </div>
    </Stack>
  );
}
