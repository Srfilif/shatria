/**
 * UsersPanel.jsx — Account administration: search, roles, suspension,
 * password reset, session sign-out and deletion.
 *
 * The server owns every rule (see docs/ADMIN.md). This panel only sends the
 * request and shows the result, so an old page cannot grant a role by itself.
 */

import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, DangerButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Banner, EmptyStateCard, LoadingState, Tag, TagRow } from '../../shared/ui/feedback.jsx';
import { SelectInput, TextInput } from '../../shared/ui/fields.jsx';
import { Stack } from '../../shared/ui/layout.jsx';

const PAGE_SIZE = 25;

/** Both staff roles. `super_admin` also holds `roles.manage`. */
function isStaff(user) {
  return user?.role === 'admin' || user?.role === 'super_admin';
}

export default function UsersPanel() {
  const { t, formatDate } = useI18n();
  const { toast, confirm } = useFeedback();
  const { user: me } = useAuth();

  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [passwordFor, setPasswordFor] = useState(null);
  const [password, setPassword] = useState('');

  // Debounce typing: one request after the user stops.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api.admin.users({ q: search, role, limit: PAGE_SIZE, offset }));
    } catch (err) {
      setData(null);
      setError(err?.message || 'The request failed.');
    } finally {
      setLoading(false);
    }
  }, [search, role, offset]);

  useEffect(() => {
    load();
  }, [load]);

  const changeRole = async (user, nextRole) => {
    const ok = await confirm({
      title: t(nextRole === 'admin' ? 'admin.grantTitle' : 'admin.revokeTitle'),
      message: t(nextRole === 'admin' ? 'admin.grantText' : 'admin.revokeText', {
        name: user.displayName || user.email,
      }),
      confirmLabel: t(nextRole === 'admin' ? 'admin.grantConfirm' : 'admin.revokeConfirm'),
      danger: nextRole !== 'admin',
    });
    if (!ok) return;
    run(user.id, () => api.admin.updateUser(user.id, { role: nextRole }), 'admin.roleToast');
  };

  const toggleDisabled = async user => {
    const disable = !user.disabledAt;
    const ok = await confirm({
      title: t(disable ? 'admin.suspendTitle' : 'admin.restoreUserTitle'),
      message: t(disable ? 'admin.suspendText' : 'admin.restoreUserText', {
        name: user.displayName || user.email,
      }),
      confirmLabel: t(disable ? 'admin.suspendConfirm' : 'admin.restoreUserConfirm'),
      danger: disable,
    });
    if (!ok) return;
    run(user.id, () => api.admin.updateUser(user.id, { disabled: disable }), disable ? 'admin.suspendedToast' : 'admin.restoredToast');
  };

  const run = async (id, action, successKey) => {
    setBusyId(id);
    try {
      await action();
      toast(t(successKey), 'success');
      await load();
    } catch (err) {
      toast(err?.message || 'The request failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const savePassword = async () => {
    if (password.length < 8) {
      toast(t('admin.passwordTooShort'), 'error');
      return;
    }
    const target = passwordFor;
    setPasswordFor(null);
    const value = password;
    setPassword('');
    await run(target.id, () => api.admin.setUserPassword(target.id, value), 'admin.passwordToast');
  };

  const remove = async user => {
    const ok = await confirm({
      title: t('admin.deleteUserTitle'),
      message: t('admin.deleteUserText', { name: user.displayName || user.email }),
      confirmLabel: t('admin.deleteUserConfirm'),
      danger: true,
    });
    if (!ok) return;
    run(user.id, () => api.admin.deleteUser(user.id), 'admin.deleteUserToast');
  };

  const total = data?.total ?? 0;
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + PAGE_SIZE, total);

  return (
    <Stack>
      <Panel title={t('admin.usersTitle')} subtitle={t('admin.usersSub')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextInput
            label={t('admin.searchLabel')}
            value={query}
            onChange={setQuery}
            placeholder={t('admin.searchPlaceholder')}
          />
          <SelectInput
            label={t('admin.filterLabel')}
            value={role}
            onChange={value => {
              setRole(String(value ?? ''));
              setOffset(0);
            }}
            options={[
              { value: '', label: t('admin.filterAll') },
              { value: 'admin', label: t('admin.filterAdmins') },
              { value: 'super_admin', label: t('admin.roleSuper') },
              { value: 'learner', label: t('admin.filterLearners') },
              { value: 'suspended', label: t('admin.filterSuspended') },
            ]}
          />
        </div>

        {error ? (
          <Banner tone="danger" title={t('admin.loadFailed')}>
            {error}
          </Banner>
        ) : null}

        {loading && !data ? <LoadingState label={t('admin.loadingUsers')} /> : null}

        {!loading && data && data.items.length === 0 ? (
          <EmptyStateCard icon="🔍" title={t('admin.noUsersTitle')} text={t('admin.noUsersText')} />
        ) : null}

        {data?.items?.length ? (
          <>
            <p className="mb-2 text-xs text-muted">{t('admin.totalLine', { from, to, total })}</p>
            <div className="flex flex-col gap-2">
              {data.items.map(user => (
                <div key={user.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
                  <div className="min-w-0 flex-1 basis-64">
                    <TagRow>
                      <Tag tone={isStaff(user) ? 'success' : 'muted'}>
                        {t(
                          user.role === 'super_admin'
                            ? 'admin.roleSuper'
                            : isStaff(user)
                              ? 'admin.roleAdmin'
                              : 'admin.roleLearner',
                        )}
                      </Tag>
                      {user.disabledAt ? <Tag tone="danger">{t('admin.suspended')}</Tag> : null}
                      {me?.id === user.id ? <Tag tone="theme">{t('admin.you')}</Tag> : null}
                      <Tag tone="muted">{t('admin.sessionsTag', { count: user.sessions })}</Tag>
                    </TagRow>
                    <p className="mt-1 truncate font-bold">
                      {user.avatar} {user.displayName}
                      {user.handle ? <span className="ml-1 text-xs font-normal text-muted">@{user.handle}</span> : null}
                    </p>
                    <p className="truncate text-xs text-muted">{user.email}</p>
                    <p className="text-xs text-muted">
                      {t('admin.userStatsLine', {
                        xp: user.stats?.xp ?? 0,
                        games: user.stats?.gamesPlayed ?? 0,
                        rating: user.stats?.rating ?? 0,
                        date: formatDate(user.createdAt),
                      })}
                    </p>
                  </div>

                  <ButtonGroup>
                    <SecondaryButton
                      size="sm"
                      disabled={busyId === user.id || me?.id === user.id}
                      onClick={() => changeRole(user, isStaff(user) ? 'learner' : 'admin')}
                    >
                      {t(isStaff(user) ? 'admin.makeLearner' : 'admin.makeAdmin')}
                    </SecondaryButton>
                    <SecondaryButton
                      size="sm"
                      disabled={busyId === user.id || me?.id === user.id}
                      onClick={() => toggleDisabled(user)}
                    >
                      {t(user.disabledAt ? 'admin.restoreUser' : 'admin.suspendUser')}
                    </SecondaryButton>
                    <SecondaryButton
                      size="sm"
                      disabled={busyId === user.id}
                      onClick={() => run(user.id, () => api.admin.revokeUserSessions(user.id), 'admin.signedOutToast')}
                    >
                      {t('admin.signOutUser')}
                    </SecondaryButton>
                    <SecondaryButton
                      size="sm"
                      disabled={busyId === user.id}
                      onClick={() => {
                        setPassword('');
                        setPasswordFor(user);
                      }}
                    >
                      {t('admin.setPassword')}
                    </SecondaryButton>
                    <DangerButton
                      size="sm"
                      disabled={busyId === user.id || me?.id === user.id}
                      onClick={() => remove(user)}
                    >
                      {t('admin.deleteUser')}
                    </DangerButton>
                  </ButtonGroup>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <SecondaryButton size="sm" disabled={offset === 0 || loading} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>
                {t('admin.prevPage')}
              </SecondaryButton>
              <SecondaryButton size="sm" disabled={to >= total || loading} onClick={() => setOffset(offset + PAGE_SIZE)}>
                {t('admin.nextPage')}
              </SecondaryButton>
            </div>
          </>
        ) : null}
      </Panel>

      {passwordFor ? (
        <Panel
          title={t('admin.passwordTitle', { name: passwordFor.displayName || passwordFor.email })}
          subtitle={t('admin.passwordHint')}
          actions={
            <SecondaryButton size="sm" onClick={() => setPasswordFor(null)}>
              {t('admin.passwordCancel')}
            </SecondaryButton>
          }
        >
          <TextInput
            label={t('admin.passwordLabel')}
            type="password"
            value={password}
            onChange={setPassword}
            maxLength={128}
          />
          <div className="mt-3">
            <Btn size="sm" disabled={password.length < 8} onClick={savePassword}>
              {t('admin.passwordSave')}
            </Btn>
          </div>
        </Panel>
      ) : null}
    </Stack>
  );
}
