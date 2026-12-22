/**
 * AuditPanel.jsx — Read-only trail of staff actions from the server.
 */

import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Banner, EmptyStateCard, LoadingState } from '../../shared/ui/feedback.jsx';
import { Stack } from '../../shared/ui/layout.jsx';
import { auditLabel } from './auditLabel.js';

export default function AuditPanel() {
  const { t, formatDate, relativeTime } = useI18n();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.admin.audit(50);
      setItems(result.items || []);
    } catch (err) {
      setError(err?.message || 'The request failed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Stack>
      <Panel
        title={t('admin.auditTitle')}
        subtitle={t('admin.auditSub')}
        actions={
          <SecondaryButton size="sm" onClick={load} disabled={loading}>
            {t('admin.reload')}
          </SecondaryButton>
        }
      >
        {error ? (
          <Banner tone="danger" title={t('admin.loadFailed')}>
            {error}
          </Banner>
        ) : null}

        {loading && !items ? <LoadingState label={t('admin.loadingAudit')} /> : null}

        {items && items.length === 0 ? (
          <EmptyStateCard icon="🗒️" title={t('admin.auditEmptyTitle')} text={t('admin.auditEmptyText')} />
        ) : null}

        {items?.length ? (
          <div className="flex flex-col gap-2">
            {items.map(entry => (
              <div key={entry.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border bg-surface p-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold">{auditLabel(t, entry.action)}</p>
                  <p className="text-xs text-muted">
                    {t('admin.auditActor', { actor: entry.actorEmail })}
                    {entry.targetEmail ? ` · ${t('admin.auditTarget', { target: entry.targetEmail })}` : ''}
                  </p>
                </div>
                <div className="text-right text-xs text-muted">
                  <p>{formatDate(entry.at)}</p>
                  <p>{relativeTime(entry.at)}</p>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </Panel>
    </Stack>
  );
}
