/**
 * SecuritySettings.jsx — Signed-in password change.
 *
 * The current password is required: it proves the person at the keyboard owns
 * the account. The API closes every other session and keeps this one.
 */

import { useState } from 'react';
import { api, ApiError } from '../../api/client.js';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn } from '../../shared/ui/buttons.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { TextInput } from '../../shared/ui/fields.jsx';
import { Stack } from '../../shared/ui/layout.jsx';
import EmailSettings from './EmailSettings.jsx';
import MfaSettings from './MfaSettings.jsx';
import SessionSettings from './SessionSettings.jsx';

const MIN_LENGTH = 10;

export default function SecuritySettings() {
  const { t } = useI18n();
  const { toast } = useFeedback();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async event => {
    event.preventDefault();
    setError('');
    if (Array.from(newPassword).length < MIN_LENGTH) {
      setError(t('auth.shortPassword'));
      return;
    }
    if (newPassword !== repeat) {
      setError(t('auth.passwordMismatch'));
      return;
    }
    setBusy(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setRepeat('');
      toast(t('auth.passwordChanged'), 'success');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack>
    <Panel title={t('auth.changeTitle')} subtitle={t('auth.changeSub')}>
      <form className="space-y-3" onSubmit={submit}>
        <TextInput
          label={t('auth.currentPassword')}
          type="password"
          value={currentPassword}
          onChange={setCurrentPassword}
          autoComplete="current-password"
        />
        <TextInput
          label={t('auth.newPassword')}
          type="password"
          value={newPassword}
          onChange={setNewPassword}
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
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <Btn type="submit" disabled={busy}>
          {busy ? t('common.loading') : t('auth.changeSubmit')}
        </Btn>
      </form>
    </Panel>

    <EmailSettings />
    <MfaSettings />
    <SessionSettings />
    </Stack>
  );
}
