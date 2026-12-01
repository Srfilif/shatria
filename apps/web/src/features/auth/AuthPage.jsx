/**
 * AuthPage.jsx — Sign in / create account.
 *
 * A standalone route (no sidebar) so the form stays the only thing on screen.
 * Errors are shown inline; a successful call hydrates the session provider and
 * returns to the dashboard.
 */

import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn } from '../../shared/ui/buttons.jsx';
import { Banner, Tag } from '../../shared/ui/feedback.jsx';
import { TextInput } from '../../shared/ui/fields.jsx';
import { ApiError } from '../../api/client.js';
import BrandMark from '../../app/layout/BrandMark.jsx';

export default function AuthPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Only same-site paths: never redirect to an address taken from the URL.
  const rawNext = params.get('next') || '';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/';
  const { status, user, busy, signIn, signUp } = useAuth();
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');

  const switchMode = next => {
    setMode(next);
    setError('');
  };

  const submit = async event => {
    event.preventDefault();
    setError('');
    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError(t('auth.invalidEmail'));
      return;
    }
    if (mode === 'signup' && password.length < 8) {
      setError(t('auth.shortPassword'));
      return;
    }
    try {
      if (mode === 'signup') {
        await signUp({ email: cleanEmail, password, displayName: displayName.trim() || undefined });
      } else {
        await signIn({ email: cleanEmail, password });
      }
      navigate(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth.errorGeneric'));
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-background p-4">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-4 inline-flex items-center gap-2 text-sm text-muted hover:text-foreground">
          {t('auth.back')}
        </Link>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-xl">
          <div className="flex items-center gap-3">
            <BrandMark className="h-12 w-12" />
            <div>
              <h1 className="text-xl font-extrabold tracking-tight">{t('auth.title')}</h1>
              <p className="text-xs text-muted">{t('auth.subtitle')}</p>
            </div>
          </div>

          {status === 'authed' ? (
            <div className="mt-6 space-y-3">
              <Banner tone="success" title={t('auth.signedInAs', { name: user?.displayName || '' })}>
                {t('auth.alreadyIn')}
              </Banner>
              <div className="flex flex-wrap gap-2">
                <Btn onClick={() => navigate('/profile')}>{t('nav.profile')}</Btn>
                <Btn variant="secondary" onClick={() => navigate('/shop')}>{t('nav.shop')}</Btn>
              </div>
            </div>
          ) : (
            <>
              <div role="tablist" aria-label={t('auth.modeLabel')} className="mt-5 flex rounded-xl border border-border p-1">
                {[
                  { id: 'signin', label: t('auth.signIn') },
                  { id: 'signup', label: t('auth.signUp') },
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={mode === tab.id}
                    onClick={() => switchMode(tab.id)}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                      mode === tab.id ? 'bg-accent/15 text-accent' : 'text-muted hover:text-foreground'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <form className="mt-4 space-y-3" onSubmit={submit}>
                {mode === 'signup' && (
                  <TextInput
                    label={t('auth.displayName')}
                    value={displayName}
                    onChange={setDisplayName}
                    maxLength={24}
                    placeholder={t('auth.namePlaceholder')}
                  />
                )}
                <TextInput
                  label={t('auth.email')}
                  type="email"
                  value={email}
                  onChange={setEmail}
                  placeholder="you@example.com"
                />
                <TextInput
                  label={t('auth.password')}
                  type="password"
                  value={password}
                  onChange={setPassword}
                  hint={mode === 'signup' ? t('auth.passwordHint') : ''}
                />

                {error ? (
                  <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
                    {error}
                  </p>
                ) : null}

                <Btn type="submit" fullWidth disabled={busy}>
                  {busy ? t('common.loading') : t(mode === 'signup' ? 'auth.submitUp' : 'auth.submitIn')}
                </Btn>
              </form>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'signup' ? 'signin' : 'signup')}
                  className="text-xs font-semibold text-accent hover:underline"
                >
                  {t(mode === 'signup' ? 'auth.switchToIn' : 'auth.switchToUp')}
                </button>
                <Tag tone="xp">🪙 {t('auth.starterCoins')}</Tag>
              </div>
            </>
          )}
        </div>

        <p className="mt-4 px-2 text-center text-xs text-muted">{t('auth.localNote')}</p>
      </div>
    </main>
  );
}
