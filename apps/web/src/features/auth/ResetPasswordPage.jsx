/**
 * ResetPasswordPage.jsx — Sets a new password from the emailed link.
 * The API consumes the token and closes every open session.
 */

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../../api/client.js';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn } from '../../shared/ui/buttons.jsx';
import { Banner } from '../../shared/ui/feedback.jsx';
import { TextInput } from '../../shared/ui/fields.jsx';
import AuthShell from './AuthShell.jsx';

const MIN_LENGTH = 10;

export default function ResetPasswordPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const submit = async event => {
    event.preventDefault();
    setError('');
    if (Array.from(password).length < MIN_LENGTH) {
      setError(t('auth.shortPassword'));
      return;
    }
    if (password !== repeat) {
      setError(t('auth.passwordMismatch'));
      return;
    }
    setBusy(true);
    try {
      await api.resetPassword({ token, password });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t('auth.resetTitle')} subtitle={t('auth.resetText')}>
      {!token ? <Banner tone="danger" title={t('auth.resetMissing')} /> : null}
      {done ? (
        <div className="space-y-4">
          <Banner tone="success" title={t('auth.resetDone')} />
          <Link to="/login" className="text-sm font-semibold text-accent hover:underline">
            {t('auth.backToSignIn')}
          </Link>
        </div>
      ) : null}
      {!done && token ? (
        <form className="space-y-3" onSubmit={submit}>
          <TextInput
            label={t('auth.newPassword')}
            type="password"
            value={password}
            onChange={setPassword}
            hint={t('auth.passwordHint')}
            autoComplete="new-password"
          />
          <TextInput
            label={t('auth.repeatPassword')}
            type="password"
            value={repeat}
            onChange={setRepeat}
            autoComplete="new-password"
          />
          {error ? (
            <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <Btn type="submit" fullWidth disabled={busy}>
            {busy ? t('common.loading') : t('auth.resetSubmit')}
          </Btn>
        </form>
      ) : null}
    </AuthShell>
  );
}
