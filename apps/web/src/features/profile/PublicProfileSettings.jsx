/**
 * PublicProfileSettings.jsx — Opt-in privacy controls: username (handle),
 * public profile with a shareable link and presence on the leaderboards.
 * Everything is private until the player turns it on.
 */

import { useEffect, useState } from 'react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn, LinkButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Banner } from '../../shared/ui/feedback.jsx';
import { TextAreaInput, TextInput, ToggleInput } from '../../shared/ui/fields.jsx';

const HANDLE_RE = /^[a-z0-9_]{3,20}$/;

export default function PublicProfileSettings() {
  const { t } = useI18n();
  const { user, updateProfile } = useAuth();
  const { toast } = useFeedback();

  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [onBoard, setOnBoard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setHandle(user?.handle || '');
    setBio(user?.bio || '');
    setIsPublic(user?.profileVisibility === 'public');
    setOnBoard(Boolean(user?.leaderboardOptIn));
  }, [user?.handle, user?.bio, user?.profileVisibility, user?.leaderboardOptIn]);

  const clean = handle.trim().toLowerCase().replace(/^@/, '');
  const link = user?.handle && user.profileVisibility === 'public' ? `${window.location.origin}/u/${user.handle}` : '';

  const save = async event => {
    event.preventDefault();
    setError('');
    if (clean && !HANDLE_RE.test(clean)) {
      setError(t('account.handleError'));
      return;
    }
    if (isPublic && !clean) {
      setError(t('account.handleRequired'));
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        ...(clean ? { handle: clean } : {}),
        bio: bio.trim(),
        profileVisibility: isPublic ? 'public' : 'private',
        leaderboardOptIn: onBoard,
      });
      toast(t('account.publicSaved'), 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast(t('account.linkCopied'), 'success');
    } catch {
      toast(t('account.copyFailed'), 'warn');
    }
  };

  return (
    <Panel title={t('account.publicTitle')} subtitle={t('account.publicSub')}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <TextInput
            label={t('account.handleLabel')}
            value={handle}
            onChange={setHandle}
            maxLength={21}
            placeholder="ada_l"
            hint={t('account.handleHint')}
          />
          <TextAreaInput label={t('account.bioLabel')} value={bio} onChange={setBio} rows={2} />
        </div>
        <ToggleInput
          label={t('account.publicToggle')}
          hint={t('account.publicToggleHint')}
          checked={isPublic}
          onChange={setIsPublic}
        />
        <ToggleInput
          label={t('account.boardToggle')}
          hint={t('account.boardToggleHint')}
          checked={onBoard}
          onChange={setOnBoard}
        />
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <div className="flex flex-wrap items-center gap-2">
          <Btn type="submit" disabled={saving}>{t('account.savePublic')}</Btn>
          {link ? (
            <>
              <SecondaryButton onClick={copy}>{t('account.copyLink')}</SecondaryButton>
              <LinkButton to={`/u/${user.handle}`} variant="ghost">{t('account.viewPublic')}</LinkButton>
            </>
          ) : null}
        </div>
        {link ? (
          <p className="text-xs text-muted">
            {t('account.yourLink')}: <code className="select-all break-all">{link}</code>
          </p>
        ) : null}
      </form>
    </Panel>
  );
}
