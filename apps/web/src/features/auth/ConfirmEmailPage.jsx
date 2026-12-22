/**
 * ConfirmEmailPage.jsx — Opens the link sent to the NEW address (phase 4).
 *
 * The API consumes the token once, moves the address and closes every
 * session, so the page ends at the sign-in form.
 */

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { LinkButton } from '../../shared/ui/buttons.jsx';
import { Banner, LoadingState } from '../../shared/ui/feedback.jsx';
import AuthShell from './AuthShell.jsx';

export default function ConfirmEmailPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState(token ? 'checking' : 'error');

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    api.confirmEmailChange(token)
      .then(() => { if (!cancelled) setState('ok'); })
      .catch(() => { if (!cancelled) setState('error'); });
    return () => { cancelled = true; };
  }, [token]);

  return (
    <AuthShell title={t('auth.confirmEmailTitle')}>
      {state === 'checking' ? <LoadingState label={t('auth.verifying')} /> : null}
      {state === 'ok' ? (
        <div className="space-y-4">
          <Banner tone="success" title={t('auth.confirmEmailOkTitle')}>
            {t('auth.confirmEmailOkText')}
          </Banner>
          <LinkButton to="/login">{t('auth.signIn')}</LinkButton>
        </div>
      ) : null}
      {state === 'error' ? (
        <div className="space-y-4">
          <Banner tone="danger" title={t('auth.confirmEmailFailed')}>
            <Link to="/login" className="font-semibold underline">{t('auth.signIn')}</Link>
          </Banner>
        </div>
      ) : null}
    </AuthShell>
  );
}
