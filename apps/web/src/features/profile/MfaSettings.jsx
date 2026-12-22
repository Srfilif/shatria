/**
 * MfaSettings.jsx — TOTP second factor and recovery codes (phase 3).
 *
 * Enrolment shows the secret once, asks for a first code from the
 * authenticator app, then shows ten single-use recovery codes. Changing or
 * removing the factor always asks for the password again.
 */

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../../api/client.js';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Banner, LoadingState, Tag } from '../../shared/ui/feedback.jsx';
import { TextInput } from '../../shared/ui/fields.jsx';

export default function MfaSettings() {
  const { t } = useI18n();
  const { toast } = useFeedback();
  const [status, setStatus] = useState(null);
  const [step, setStep] = useState('idle');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState(null);
  const [codes, setCodes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setStatus(await api.mfaStatus());
    } catch {
      setStatus({ enabled: false, pending: false, recoveryCodesRemaining: 0 });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const reset = () => {
    setStep('idle');
    setPassword('');
    setCode('');
    setError('');
  };

  const fail = err => setError(err instanceof ApiError ? err.message : t('auth.errorGeneric'));

  const startSetup = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api.startMfaSetup(password);
      setSetup(data);
      setPassword('');
      setCode('');
      setStep('setup');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api.enableMfa(code.trim());
      setCodes(data.recoveryCodes);
      setCode('');
      setStep('codes');
      await load();
      toast(t('security.mfaEnabled'), 'success');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api.regenerateRecoveryCodes(password);
      setCodes(data.recoveryCodes);
      setPassword('');
      setStep('codes');
      await load();
      toast(t('security.mfaRegenerated'), 'success');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const disable = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.disableMfa({ password, code: code.trim() });
      setPassword('');
      setCode('');
      setStep('idle');
      await load();
      toast(t('security.mfaDisabled'), 'success');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      toast(t('security.mfaCopied'), 'success');
    } catch {
      toast(t('security.mfaCopyFailed'), 'warn');
    }
  };

  const enabled = Boolean(status?.enabled);

  return (
    <Panel
      title={t('security.mfaTitle')}
      subtitle={t('security.mfaSub')}
      actions={
        status ? (
          <Tag tone={enabled ? 'success' : 'muted'}>
            {enabled ? t('security.mfaOn') : t('security.mfaOff')}
          </Tag>
        ) : null
      }
    >
      {status == null ? (
        <LoadingState label={t('security.mfaLoading')} />
      ) : step === 'codes' && codes ? (
        <div className="space-y-3">
          <Banner tone="info" title={t('security.mfaRecoveryTitle')}>
            {t('security.mfaRecoveryHint')}
          </Banner>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {codes.map(value => (
              <li key={value}>
                <code className="block select-all rounded-lg border border-border px-2 py-1 text-center text-sm">
                  {value}
                </code>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <SecondaryButton size="sm" onClick={copy}>{t('security.mfaCopy')}</SecondaryButton>
            <Btn size="sm" onClick={reset}>{t('common.close')}</Btn>
          </div>
        </div>
      ) : step === 'setup' && setup ? (
        <form className="space-y-3" onSubmit={confirm}>
          <p className="text-sm text-muted">{t('security.mfaSetupHint')}</p>
          <p className="text-xs font-medium text-muted">{t('security.mfaSecret')}</p>
          <code className="block select-all break-all rounded-lg border border-border bg-surface-secondary px-3 py-2 text-sm">
            {setup.secret}
          </code>
          <a
            className="inline-block text-xs font-semibold text-accent hover:underline"
            href={setup.otpauthUrl}
          >
            {t('security.mfaOpenApp')}
          </a>
          <TextInput
            label={t('security.mfaCode')}
            value={code}
            onChange={setCode}
            maxLength={20}
            placeholder="123456"
          />
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <div className="flex flex-wrap gap-2">
            <Btn type="submit" disabled={busy}>
              {busy ? t('common.loading') : t('security.mfaConfirm')}
            </Btn>
            <SecondaryButton onClick={reset}>{t('common.cancel')}</SecondaryButton>
          </div>
        </form>
      ) : step === 'regenerate' ? (
        <form className="space-y-3" onSubmit={regenerate}>
          <p className="text-sm text-muted">{t('security.mfaPasswordPrompt')}</p>
          <TextInput
            label={t('auth.password')}
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
          />
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <div className="flex flex-wrap gap-2">
            <Btn type="submit" disabled={busy}>
              {busy ? t('common.loading') : t('security.mfaRegenerate')}
            </Btn>
            <SecondaryButton onClick={reset}>{t('common.cancel')}</SecondaryButton>
          </div>
        </form>
      ) : step === 'disable' ? (
        <form className="space-y-3" onSubmit={disable}>
          <p className="text-sm text-muted">{t('security.mfaDisableHint')}</p>
          <TextInput
            label={t('auth.password')}
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
          />
          <TextInput
            label={t('security.mfaCode')}
            value={code}
            onChange={setCode}
            maxLength={20}
            placeholder="123456"
          />
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <div className="flex flex-wrap gap-2">
            <Btn type="submit" variant="danger" disabled={busy}>
              {busy ? t('common.loading') : t('security.mfaDisable')}
            </Btn>
            <SecondaryButton onClick={reset}>{t('common.cancel')}</SecondaryButton>
          </div>
        </form>
      ) : enabled ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            {t('security.mfaRecoveryRemaining', {
              count: status.recoveryCodesRemaining,
            })}
          </p>
          <div className="flex flex-wrap gap-2">
            <SecondaryButton size="sm" onClick={() => { setError(''); setStep('regenerate'); }}>
              {t('security.mfaRegenerate')}
            </SecondaryButton>
            <Btn
              size="sm"
              variant="danger"
              onClick={() => { setError(''); setStep('disable'); }}
            >
              {t('security.mfaDisable')}
            </Btn>
          </div>
        </div>
      ) : (
        <form className="space-y-3" onSubmit={startSetup}>
          <p className="text-sm text-muted">{t('security.mfaPasswordPrompt')}</p>
          <TextInput
            label={t('auth.password')}
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
          />
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <Btn type="submit" disabled={busy}>
            {busy ? t('common.loading') : t('security.mfaEnable')}
          </Btn>
        </form>
      )}
    </Panel>
  );
}
