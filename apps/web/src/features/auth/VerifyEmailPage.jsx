/**
 * VerifyEmailPage.jsx — Opens the link from the verification email.
 * The token travels in the query string; the API consumes it once.
 */

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { LinkButton } from '../../shared/ui/buttons.jsx';
import { Banner, LoadingState } from '../../shared/ui/feedback.jsx';
import AuthShell from './AuthShell.jsx';

export default function VerifyEmailPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState(token ? 'checking' : 'error');

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    api.verifyEmail(token)
      .then(() => { if (!cancelled) setState('ok'); })
      .catch(() => { if (!cancelled) setState('error'); });
    return () => { cancelled = true; };
  }, [token]);

  return (
    <AuthShell title={t('auth.verifyTitle')}>
      {state === 'checking' ? <LoadingState label={t('auth.verifying')} /> : null}
      {state === 'ok' ? (
        <div className="space-y-4">
          <Banner tone="success" title={t('auth.verifiedTitle')}>{t('auth.verifiedText')}</Banner>
          <LinkButton to="/login">{t('auth.signIn')}</LinkButton>
        </div>
      ) : null}
      {state === 'error' ? (
        <div className="space-y-4">
          <Banner tone="danger" title={t('auth.verifyFailed')}>
            <Link to="/login" className="font-semibold underline">{t('auth.resend')}</Link>
          </Banner>
        </div>
      ) : null}
    </AuthShell>
  );
}
