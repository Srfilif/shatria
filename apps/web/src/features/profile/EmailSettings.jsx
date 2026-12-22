/**
 * EmailSettings.jsx — Verified email change (phase 4).
 *
 * The password is the reauthentication. The link goes to the NEW address, so
 * a mistyped address cannot move the account; nothing changes until it is
 * opened.
 */

import { useState } from 'react';
import { api, ApiError } from '../../api/client.js';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn } from '../../shared/ui/buttons.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Banner } from '../../shared/ui/feedback.jsx';
import { TextInput } from '../../shared/ui/fields.jsx';

export default function EmailSettings() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useFeedback();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api.requestEmailChange({ email: email.trim(), password });
      setPending(data.pendingEmail);
      setEmail('');
      setPassword('');
      toast(t('security.emailChangedOk'), 'success');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={t('security.emailTitle')} subtitle={t('security.emailSub')}>
      <div className="space-y-3">
        <p className="text-sm text-muted">
          {t('security.emailCurrent')}: <span className="font-semibold">{user?.email ?? '—'}</span>
        </p>

        {pending ? (
          <Banner tone="info" title={t('security.emailPendingTitle')}>
            {t('security.emailPendingText', { email: pending })}
          </Banner>
        ) : null}

        <form className="space-y-3" onSubmit={submit}>
          <TextInput
            label={t('security.emailNew')}
            type="email"
            value={email}
            onChange={setEmail}
            autoComplete="email"
          />
          <TextInput
            label={t('security.emailPassword')}
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
          />
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <Btn type="submit" disabled={busy || !email.trim() || !password}>
            {busy ? t('common.loading') : t('security.emailSubmit')}
          </Btn>
        </form>
      </div>
    </Panel>
  );
}
