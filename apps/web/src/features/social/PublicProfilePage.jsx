/**
 * PublicProfilePage.jsx — Shareable read-only profile at /u/:handle.
 *
 * Standalone page (no app shell, no session needed). A private or missing
 * profile shows the same "not found" state.
 */

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import BrandMark from '../../app/layout/BrandMark.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn, LinkButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Panel, StatCard } from '../../shared/ui/cards.jsx';
import { EmptyStateCard, LoadingState } from '../../shared/ui/feedback.jsx';
import { StatGrid } from '../../shared/ui/layout.jsx';
import { HistoryList, HistoryRow, OutcomeBadge } from '../../shared/ui/lists.jsx';

const TONES = { win: 'success', loss: 'danger', draw: 'muted' };
const LETTERS = { win: 'W', loss: 'L', draw: 'D' };

export default function PublicProfilePage() {
  const { handle } = useParams();
  const { t, formatDate } = useI18n();
  const { toast } = useFeedback();
  const { status: authStatus, user } = useAuth();
  const [friendState, setFriendState] = useState('idle');
  const [state, setState] = useState({ status: 'loading', profile: null });

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading', profile: null });
    api
      .publicProfile(handle)
      .then(data => !cancelled && setState({ status: 'ready', profile: data.profile }))
      .catch(() => !cancelled && setState({ status: 'missing', profile: null }));
    return () => { cancelled = true; };
  }, [handle]);

  useEffect(() => {
    const name = state.profile?.displayName;
    document.title = name ? `${name} · Shatria` : 'Shatria';
  }, [state.profile]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast(t('social.linkCopied'), 'success');
    } catch {
      toast(window.location.href, 'info');
    }
  };

  const addFriend = async () => {
    setFriendState('busy');
    try {
      const res = await api.requestFriend(handle);
      setFriendState(res.status === 'accepted' ? 'friends' : 'sent');
      toast(t(res.status === 'accepted' ? 'friends.accepted' : 'friends.requestSent'), 'success');
    } catch (err) {
      const known = ['request_exists', 'already_friends'].includes(err.code);
      setFriendState(err.code === 'already_friends' ? 'friends' : known ? 'sent' : 'idle');
      if (!known) toast(err.message, 'error');
    }
  };

  const profile = state.profile;
  const canAdd = authStatus === 'authed' && user?.handle !== profile?.handle;
  const stats = profile?.stats;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2.5" aria-label="Shatria">
          <BrandMark className="h-10 w-10" />
          <span className="font-display text-xl font-bold tracking-tight">shatria</span>
        </Link>
        <LinkButton to="/login" variant="secondary" size="sm">{t('social.createYours')}</LinkButton>
      </header>

      {state.status === 'loading' && <LoadingState label={t('social.loading')} />}

      {state.status === 'missing' && (
        <EmptyStateCard
          icon="🔒"
          title={t('social.notFoundTitle')}
          text={t('social.notFoundText')}
          action={<LinkButton to="/">{t('social.backHome')}</LinkButton>}
        />
      )}

      {profile && (
        <>
          <Panel>
            <div className="flex flex-wrap items-center gap-4">
              <div
                aria-hidden="true"
                className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-border bg-surface-secondary text-3xl"
              >
                {profile.avatar}
              </div>
              <div className="min-w-0 flex-1 basis-52">
                <h1 className="text-2xl font-extrabold tracking-tight">{profile.displayName}</h1>
                <p className="text-sm text-muted">
                  @{profile.handle} · {t('social.level', { level: stats.level })} ·{' '}
                  {t('social.joined', { date: formatDate(profile.joinedAt) })}
                </p>
                {profile.bio ? <p className="mt-2 text-sm">{profile.bio}</p> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {canAdd ? (
                  <Btn size="sm" disabled={friendState !== 'idle'} onClick={addFriend}>
                    {friendState === 'friends' ? t('friends.alreadyFriends') : friendState === 'sent' ? t('friends.requested') : t('friends.add')}
                  </Btn>
                ) : null}
                <SecondaryButton size="sm" onClick={copy}>{t('social.shareLink')}</SecondaryButton>
              </div>
            </div>
          </Panel>

          <StatGrid>
            <StatCard label={t('social.rating')} value={stats.rating} />
            <StatCard label={t('social.tactics')} value={stats.tacticsRating} />
            <StatCard label={t('social.reputation')} value={stats.reputation} />
            <StatCard
              label={t('social.games')}
              value={stats.gamesPlayed}
              sub={t('social.record', { wins: stats.wins, draws: stats.draws, losses: stats.losses })}
            />
            <StatCard label={t('social.lessons')} value={stats.lessonsCompleted} />
            <StatCard label={t('social.solved')} value={stats.tacticsSolved} sub={`${t('social.bestStreak')}: ${stats.streakBest}`} />
          </StatGrid>

          {Object.keys(profile.onlineRatings || {}).length > 0 && (
            <StatGrid>
              {Object.entries(profile.onlineRatings).map(([pool, r]) => (
                <StatCard
                  key={pool}
                  label={t(`online.pool.${pool}`)}
                  value={`${r.rating}${r.provisional ? '?' : ''}`}
                  sub={t('social.onlineGames', { count: r.games })}
                />
              ))}
            </StatGrid>
          )}

          <Panel title={t('social.recentGames')}>
            {profile.recentGames.length ? (
              <HistoryList>
                {profile.recentGames.map((game, index) => (
                  <HistoryRow
                    key={`${game.at}-${index}`}
                    icon={<OutcomeBadge tone={TONES[game.outcome] || 'muted'}>{LETTERS[game.outcome] || 'D'}</OutcomeBadge>}
                    title={game.opponent || 'Bot'}
                    sub={t('social.gameSub', { moves: game.moves, date: formatDate(game.at) })}
                    meta={<span className="text-xs text-muted">{game.accuracy != null ? `${Math.round(game.accuracy)}%` : ''}</span>}
                  />
                ))}
              </HistoryList>
            ) : (
              <p className="text-sm text-muted">{t('social.noGames')}</p>
            )}
          </Panel>
        </>
      )}
    </main>
  );
}
