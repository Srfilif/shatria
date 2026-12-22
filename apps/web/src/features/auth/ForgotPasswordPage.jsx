/**
 * ForgotPasswordPage.jsx — Asks for a reset link.
 * The answer is always the same, so the page cannot tell who has an account.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../../api/client.js';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn } from '../../shared/ui/buttons.jsx';
import { Banner } from '../../shared/ui/feedback.jsx';
import { TextInput } from '../../shared/ui/fields.jsx';
import AuthShell from './AuthShell.jsx';

export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const submit = async event => {
    event.preventDefault();
    setError('');
    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError(t('auth.invalidEmail'));
      return;
    }
    setBusy(true);
    try {
      await api.forgotPassword(cleanEmail);
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t('auth.forgotTitle')} subtitle={t('auth.forgotText')}>
      {sent ? (
        <div className="space-y-4">
          <Banner tone="success" title={t('auth.forgotSent')} />
          <Link to="/login" className="text-sm font-semibold text-accent hover:underline">
            {t('auth.backToSignIn')}
          </Link>
        </div>
      ) : (
        <form className="space-y-3" onSubmit={submit}>
          <TextInput label={t('auth.email')} type="email" value={email} onChange={setEmail} />
          {error ? (
            <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <Btn type="submit" fullWidth disabled={busy}>
            {busy ? t('common.loading') : t('auth.forgotSubmit')}
          </Btn>
        </form>
      )}
    </AuthShell>
  );
}
