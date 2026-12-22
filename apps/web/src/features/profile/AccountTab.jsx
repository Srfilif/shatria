/**
 * AccountTab.jsx — Server-side identity: reputation, ratings, wallet, game
 * history and leaderboard. Everything here comes from the API, not from the
 * local profile, and the empty/guest states are explicit.
 */

import { useEffect, useState } from 'react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn, LinkButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Panel, StatCard } from '../../shared/ui/cards.jsx';
import { Banner, EmptyStateCard, LoadingState, Tag, TagRow } from '../../shared/ui/feedback.jsx';
import { TextInput } from '../../shared/ui/fields.jsx';
import { Grid2, Stack, StatGrid } from '../../shared/ui/layout.jsx';
import { HistoryList, HistoryRow } from '../../shared/ui/lists.jsx';
import { Link } from 'react-router-dom';
import PublicProfileSettings from './PublicProfileSettings.jsx';
import SecuritySettings from './SecuritySettings.jsx';

const LB_CATEGORIES = [
  ['rating', 'account.lbRating'],
  ['tactics', 'account.lbTactics'],
  ['xp', 'account.lbXp'],
  ['streak', 'account.lbStreak'],
  ['wins', 'account.lbWins'],
  ['bullet', 'online.pool.bullet'],
  ['blitz', 'online.pool.blitz'],
  ['rapid', 'online.pool.rapid'],
];
const LB_FIELD = { rating: 'rating', tactics: 'tacticsRating', xp: 'xp', streak: 'streakBest', wins: 'wins', bullet: 'rating', blitz: 'rating', rapid: 'rating' };

export default function AccountTab() {
  const { t, formatDate } = useI18n();
  const {
    status, user, account, loadout, loadGames, loadLeaderboard, loadProgress,
    syncLearning, updateProfile, signOut,
  } = useAuth();
  const { toast } = useFeedback();

  const [games, setGames] = useState(null);
  const [leaders, setLeaders] = useState([]);
  const [category, setCategory] = useState('rating');
  const [progress, setProgress] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (status !== 'authed') return undefined;
    let cancelled = false;
    Promise.all([loadGames(8), loadLeaderboard(category), loadProgress()])
      .then(([gameData, boardData, progressData]) => {
        if (cancelled) return;
        setGames(gameData.games);
        setLeaders(boardData.players.slice(0, 10));
        setProgress(progressData);
      })
      .catch(() => {
        if (!cancelled) {
          setGames([]);
          setLeaders([]);
        }
      });
    return () => { cancelled = true; };
  }, [status, category, loadGames, loadLeaderboard, loadProgress]);

  useEffect(() => {
    setName(user?.displayName || '');
  }, [user?.displayName]);

  if (status === 'loading') return <LoadingState label={t('account.loading')} />;

  if (status !== 'authed') {
    return (
      <Stack>
        <Banner tone="info" title={t('auth.guestTitle')}>{t('auth.guestText')}</Banner>
        <EmptyStateCard
          icon="👤"
          title={t('auth.neededTitle')}
          text={t('auth.neededText')}
          action={<LinkButton to="/login">{t('auth.signIn')}</LinkButton>}
        />
      </Stack>
    );
  }

  const saveName = async event => {
    event.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError(t('account.nameError'));
      return;
    }
    setSaving(true);
    try {
      await updateProfile({ displayName: name.trim() });
      toast(t('account.saved'), 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const syncNow = async () => {
    setSyncing(true);
    try {
      const remote = await syncLearning();
      if (remote) {
        setProgress(remote);
        toast(t('account.syncDone'), 'success');
      } else {
        toast(t('account.syncError'), 'error');
      }
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Stack>
      <Panel>
        <div className="flex flex-wrap items-center gap-4">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-border bg-surface-secondary text-3xl" aria-hidden="true">
            {user.avatar}
          </div>
          <div className="min-w-0 flex-1 basis-52">
            <h2 className="text-lg font-extrabold">{user.displayName}</h2>
            <p className="text-sm text-muted">{user.email}</p>
            <TagRow className="mt-2">
              <Tag tone="success">{t('account.reputationTag', { value: account.reputation })}</Tag>
              <Tag tone="rating">{t('account.ratingTag', { value: account.rating })}</Tag>
              <Tag tone="xp">{t('account.coinsTag', { value: account.coins })}</Tag>
              <Tag tone="muted">{t('account.joinedTag', { date: formatDate(user.createdAt) })}</Tag>
            </TagRow>
          </div>
          <div className="flex flex-wrap gap-2">
            <LinkButton to="/shop" variant="secondary" size="sm">{t('nav.shop')}</LinkButton>
            <SecondaryButton size="sm" onClick={() => { signOut(); }}>{t('auth.signOut')}</SecondaryButton>
          </div>
        </div>
      </Panel>

      <StatGrid>
        <StatCard label={t('account.xp')} value={account.xp} sub={t('account.level', { level: account.level })} />
        <StatCard
          label={t('account.reputation')}
          value={account.reputation}
          sub={t('account.reputationSub')}
        />
        <StatCard
          label={t('account.playRating')}
          value={account.rating}
          sub={t('account.played', { count: account.ratingGames })}
        />
        <StatCard
          label={t('account.tacticsRating')}
          value={account.tacticsRating}
          sub={t('account.solved', { count: account.tacticsSolved })}
        />
        <StatCard
          label={t('account.games')}
          value={account.gamesPlayed}
          sub={t('account.gamesSub', { w: account.wins, l: account.losses, d: account.draws })}
        />
        <StatCard
          label={t('account.streak')}
          value={t('account.streakValue', { count: account.streak.current })}
          sub={t('account.streakSub', { best: account.streak.best })}
        />
      </StatGrid>

      <Grid2>
        <Panel title={t('account.editTitle')} subtitle={t('account.editSub')}>
          <form onSubmit={saveName} className="space-y-3">
            <TextInput
              label={t('auth.displayName')}
              value={name}
              onChange={setName}
              maxLength={24}
            />
            {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
            <Btn type="submit" disabled={saving}>{saving ? t('common.loading') : t('account.save')}</Btn>
          </form>
          <p className="mt-3 text-xs text-muted">
            {t('account.equippedLine', {
              board: t(`shop.items.${loadout?.board || 'board-classic'}.name`),
              pieces: t(`shop.items.${loadout?.pieces || 'pieces-classic'}.name`),
            })}
          </p>
        </Panel>

        <Panel title={t('account.serverHistory')} subtitle={t('account.serverHistorySub')}>
          {games == null ? (
            <LoadingState label={t('account.loading')} />
          ) : games.length === 0 ? (
            <EmptyStateCard icon="♟" title={t('account.noGamesTitle')} text={t('account.noGamesText')} />
          ) : (
            <HistoryList>
              {games.map(game => (
                <HistoryRow
                  key={game.id}
                  icon={
                    <Tag tone={game.outcome === 'win' ? 'success' : game.outcome === 'loss' ? 'danger' : 'muted'}>
                      {t(`account.outcome.${game.outcome}`)}
                    </Tag>
                  }
                  title={game.opponent || t('account.serverGame')}
                  sub={t('account.gameLine', { date: formatDate(game.createdAt), moves: game.moves })}
                  meta={
                    <span className={game.ratingDelta >= 0 ? 'text-success' : 'text-danger'}>
                      {game.ratingDelta >= 0 ? '+' : ''}{game.ratingDelta}
                    </span>
                  }
                />
              ))}
            </HistoryList>
          )}
        </Panel>
      </Grid2>

      <Panel
        title={t('account.learningTitle')}
        subtitle={t('account.learningSub')}
        actions={
          <SecondaryButton size="sm" disabled={syncing} onClick={syncNow}>
            {syncing ? t('account.syncing') : t('account.syncBtn')}
          </SecondaryButton>
        }
      >
        <StatGrid>
          <StatCard
            label={t('account.lessonsSynced')}
            value={progress?.totals?.lessons ?? '—'}
            sub={t('account.lessonsSyncedSub')}
          />
          <StatCard
            label={t('account.exercisesSynced')}
            value={progress?.totals?.exercises ?? '—'}
            sub={t('account.exercisesSyncedSub')}
          />
        </StatGrid>
        <p className="mt-2 text-xs text-muted">{t('account.learningNote')}</p>
      </Panel>

      <PublicProfileSettings />

      <SecuritySettings />

      <Panel title={t('account.leaderboard')} subtitle={t('account.leaderboardSub')}>
        <div role="group" aria-label={t('account.lbCategories')} className="mb-3 flex flex-wrap gap-1.5">
          {LB_CATEGORIES.map(([id, key]) => (
            <Btn
              key={id}
              size="sm"
              variant={category === id ? 'primary' : 'secondary'}
              onClick={() => setCategory(id)}
              aria-pressed={category === id}
            >
              {t(key)}
            </Btn>
          ))}
        </div>
        {leaders.length === 0 ? (
          <EmptyStateCard icon="🏆" title={t('account.noLeadersTitle')} text={t('account.noLeadersText') + ' ' + t('account.lbOptInHint')} />
        ) : (
          <ol className="divide-y divide-border">
            {leaders.map(player => (
              <li key={`${player.rank}-${player.displayName}`} className="flex items-center gap-3 py-2">
                <span className="w-6 text-center font-mono text-sm text-muted">{player.rank}</span>
                <span className="text-xl" aria-hidden="true">{player.avatar}</span>
                {player.handle ? (
                  <Link to={`/u/${player.handle}`} className="min-w-0 flex-1 truncate text-sm font-semibold hover:text-accent">
                    {player.displayName}
                  </Link>
                ) : (
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{player.displayName}</span>
                )}
                <Tag tone="muted">{t('account.repShort', { value: player.reputation })}</Tag>
                <span className="w-14 text-right font-mono text-sm">{player[LB_FIELD[category]]}</span>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <p className="px-1 text-xs text-muted">{t('account.honestNote')}</p>
    </Stack>
  );
}
