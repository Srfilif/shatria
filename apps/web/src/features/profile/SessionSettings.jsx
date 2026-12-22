/**
 * SessionSettings.jsx — Device list with remote sign-out (phase 3).
 *
 * The API returns one row per open session, a friendly-enough device label and
 * whether it is the session making the request. The account owner can close
 * one device or every other device; the server enforces ownership again.
 */

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../../api/client.js';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Banner, LoadingState, Tag } from '../../shared/ui/feedback.jsx';

function deviceLabel(userAgent, fallback) {
  if (!userAgent) return fallback;
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /Firefox\//.test(userAgent)
      ? 'Firefox'
      : /Chrome\//.test(userAgent)
        ? 'Chrome'
        : /Safari\//.test(userAgent)
          ? 'Safari'
          : '';
  const system = /Windows/.test(userAgent)
    ? 'Windows'
    : /Android/.test(userAgent)
      ? 'Android'
      : /(iPhone|iPad)/.test(userAgent)
        ? 'iOS'
        : /Mac OS X/.test(userAgent)
          ? 'macOS'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : '';
  return [browser, system].filter(Boolean).join(' · ') || userAgent.slice(0, 80);
}

export default function SessionSettings() {
  const { t, formatDate } = useI18n();
  const { toast } = useFeedback();
  const [sessions, setSessions] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api.sessions();
      setSessions(data.sessions);
    } catch {
      setSessions([]);
      setError(t('security.sessionsError'));
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const revoke = async session => {
    setBusy(true);
    setError('');
    try {
      await api.revokeSession(session.id);
      toast(t('security.revoked'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const revokeOthers = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await api.revokeOtherSessions();
      toast(t('security.revokedOthers', { count: result?.revoked ?? 0 }), 'success');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={t('security.sessionsTitle')} subtitle={t('security.sessionsSub')}>
      {sessions == null ? (
        <LoadingState label={t('common.loading')} />
      ) : sessions.length === 0 ? (
        <p className="text-sm text-muted">{t('security.sessionsEmpty')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {sessions.map(session => (
            <li key={session.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1 basis-52">
                <p className="truncate text-sm font-semibold">
                  {deviceLabel(session.userAgent, t('security.unknownDevice'))}
                </p>
                <p className="text-xs text-muted">
                  {t('security.lastUsed', { date: formatDate(session.lastUsedAt) })}
                </p>
              </div>
              {session.current ? <Tag tone="success">{t('security.current')}</Tag> : null}
              <Btn
                variant="secondary"
                size="sm"
                disabled={busy || session.current}
                onClick={() => revoke(session)}
              >
                {t('security.revoke')}
              </Btn>
            </li>
          ))}
        </ul>
      )}
      {error ? <Banner tone="danger">{error}</Banner> : null}
      {sessions && sessions.length > 1 ? (
        <div className="mt-3">
          <SecondaryButton size="sm" disabled={busy} onClick={revokeOthers}>
            {t('security.revokeOthers')}
          </SecondaryButton>
        </div>
      ) : null}
    </Panel>
  );
}
