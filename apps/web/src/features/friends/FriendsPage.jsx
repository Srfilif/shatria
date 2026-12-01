/**
 * FriendsPage.jsx — Friends: add by username, answer requests, see who is who
 * and compare progress in a friends-only ranking.
 *
 * Players are findable only if they made their profile public. Blocking is
 * silent for the blocked player. Everything here comes from the API.
 */

import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn, GhostButton, LinkButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Banner, EmptyStateCard, LoadingState, Tag } from '../../shared/ui/feedback.jsx';
import { TextInput } from '../../shared/ui/fields.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';

const CATEGORIES = [
  ['rating', 'account.lbRating'],
  ['tactics', 'account.lbTactics'],
  ['xp', 'account.lbXp'],
  ['streak', 'account.lbStreak'],
  ['wins', 'account.lbWins'],
];
const FIELD = { rating: 'rating', tactics: 'tacticsRating', xp: 'xp', streak: 'streakBest', wins: 'wins' };

function Person({ user, children }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border py-2.5 last:border-0">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-secondary text-xl" aria-hidden="true">
        {user.avatar}
      </span>
      <div className="min-w-0 flex-1 basis-40">
        {user.handle ? (
          <Link to={`/u/${user.handle}`} className="block truncate text-sm font-semibold hover:text-accent">
            {user.displayName}
          </Link>
        ) : (
          <span className="block truncate text-sm font-semibold">{user.displayName}</span>
        )}
        <p className="text-xs text-muted">
          {user.handle ? `@${user.handle} · ` : ''}
          {t('social.level', { level: user.level })} · {user.rating}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

export default function FriendsPage() {
  const { t } = useI18n();
  const { status } = useAuth();
  const { toast } = useFeedback();
  const navigate = useNavigate();
  const location = useLocation();

  const [data, setData] = useState(null);
  const [board, setBoard] = useState(null);
  const [category, setCategory] = useState('rating');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api.friends());
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    if (status === 'authed') load();
  }, [status, load, location.key]);

  useEffect(() => {
    if (status !== 'authed') return undefined;
    let cancelled = false;
    api.friendsLeaderboard(category).then(res => !cancelled && setBoard(res.players)).catch(() => {});
    return () => { cancelled = true; };
  }, [status, category, data]);

  const run = async (action, doneKey) => {
    setBusy(true);
    setError('');
    try {
      await action();
      if (doneKey) toast(t(doneKey), 'success');
      await load();
    } catch (err) {
      setError(t(`friends.err.${err.code}`) === `friends.err.${err.code}` ? err.message : t(`friends.err.${err.code}`));
    } finally {
      setBusy(false);
    }
  };

  const search = async event => {
    event.preventDefault();
    setError('');
    try {
      setResults((await api.searchFriends(query.trim())).players);
    } catch (err) {
      setError(err.message);
    }
  };

  if (status === 'loading') return <LoadingState label={t('friends.loading')} />;
  if (status !== 'authed') {
    return (
      <Stack>
        <PageHeader title={t('friends.title')} subtitle={t('friends.subtitle')} />
        <EmptyStateCard
          icon="🤝"
          title={t('friends.guestTitle')}
          text={t('friends.guestText')}
          action={<LinkButton to="/login">{t('auth.signIn')}</LinkButton>}
        />
      </Stack>
    );
  }
  if (!data) return <LoadingState label={t('friends.loading')} />;

  const { friends, incoming, outgoing, blocked } = data;

  return (
    <Stack>
      <PageHeader title={t('friends.title')} subtitle={t('friends.subtitle')} />
      {error ? <Banner tone="danger">{error}</Banner> : null}

      <Panel title={t('friends.addTitle')} subtitle={t('friends.addHint')}>
        <form onSubmit={search} className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 basis-56">
            <TextInput label={t('account.handleLabel')} value={query} onChange={setQuery} placeholder="ada_l" maxLength={21} />
          </div>
          <Btn type="submit" disabled={query.trim().length < 3}>{t('friends.search')}</Btn>
        </form>
        {results ? (
          results.length ? (
            <div className="mt-3">
              {results.map(player => (
                <Person key={player.handle} user={player}>
                  {player.relation === 'none' && (
                    <Btn size="sm" disabled={busy} onClick={() => run(() => api.requestFriend(player.handle), 'friends.requestSent').then(() => setResults(null))}>
                      {t('friends.add')}
                    </Btn>
                  )}
                  {player.relation === 'requested' && <Tag tone="muted">{t('friends.requested')}</Tag>}
                  {player.relation === 'incoming' && <Tag tone="info">{t('friends.theyAsked')}</Tag>}
                  {player.relation === 'friend' && <Tag tone="success">{t('friends.alreadyFriends')}</Tag>}
                </Person>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">{t('friends.noResults')}</p>
          )
        ) : null}
      </Panel>

      {incoming.length > 0 && (
        <Panel title={t('friends.incoming', { count: incoming.length })}>
          {incoming.map(entry => (
            <Person key={entry.id} user={entry.user}>
              <Btn size="sm" disabled={busy} onClick={() => run(() => api.acceptFriend(entry.id), 'friends.accepted')}>{t('friends.accept')}</Btn>
              <SecondaryButton size="sm" disabled={busy} onClick={() => run(() => api.removeFriend(entry.id))}>{t('friends.decline')}</SecondaryButton>
              <GhostButton size="sm" disabled={busy} onClick={() => run(() => api.blockFriend(entry.id), 'friends.blockedDone')}>{t('friends.block')}</GhostButton>
            </Person>
          ))}
        </Panel>
      )}

      <Panel title={t('friends.mine', { count: friends.length })}>
        {friends.length ? (
          friends.map(entry => (
            <Person key={entry.id} user={entry.user}>
              <Btn size="sm" variant="secondary" disabled={busy} onClick={() => navigate(`/online?friend=${entry.id}`)}>{t('friends.challenge')}</Btn>
              <GhostButton size="sm" disabled={busy} onClick={() => run(() => api.removeFriend(entry.id), 'friends.removed')}>{t('friends.remove')}</GhostButton>
              <GhostButton size="sm" disabled={busy} onClick={() => run(() => api.blockFriend(entry.id), 'friends.blockedDone')}>{t('friends.block')}</GhostButton>
            </Person>
          ))
        ) : (
          <EmptyStateCard icon="🤝" title={t('friends.emptyTitle')} text={t('friends.emptyText')} />
        )}
      </Panel>

      {outgoing.length > 0 && (
        <Panel title={t('friends.outgoing', { count: outgoing.length })}>
          {outgoing.map(entry => (
            <Person key={entry.id} user={entry.user}>
              <SecondaryButton size="sm" disabled={busy} onClick={() => run(() => api.removeFriend(entry.id), 'friends.cancelled')}>{t('friends.cancel')}</SecondaryButton>
            </Person>
          ))}
        </Panel>
      )}

      <Panel title={t('friends.ranking')} subtitle={t('friends.rankingSub')}>
        <div role="group" aria-label={t('account.lbCategories')} className="mb-3 flex flex-wrap gap-1.5">
          {CATEGORIES.map(([id, key]) => (
            <Btn key={id} size="sm" variant={category === id ? 'primary' : 'secondary'} onClick={() => setCategory(id)} aria-pressed={category === id}>
              {t(key)}
            </Btn>
          ))}
        </div>
        <ol className="divide-y divide-border">
          {(board || []).map(player => (
            <li key={`${player.rank}-${player.displayName}`} className={`flex items-center gap-3 py-2 ${player.me ? 'font-bold' : ''}`}>
              <span className="w-6 text-center font-mono text-sm text-muted">{player.rank}</span>
              <span className="text-xl" aria-hidden="true">{player.avatar}</span>
              <span className="min-w-0 flex-1 truncate text-sm">
                {player.displayName} {player.me ? <Tag tone="info">{t('friends.you')}</Tag> : null}
              </span>
              <span className="font-mono text-sm">{player[FIELD[category]]}</span>
            </li>
          ))}
        </ol>
      </Panel>

      {blocked.length > 0 && (
        <Panel title={t('friends.blocked', { count: blocked.length })}>
          {blocked.map(entry => (
            <Person key={entry.id} user={entry.user}>
              <SecondaryButton size="sm" disabled={busy} onClick={() => run(() => api.removeFriend(entry.id), 'friends.unblocked')}>{t('friends.unblock')}</SecondaryButton>
            </Person>
          ))}
        </Panel>
      )}
    </Stack>
  );
}
