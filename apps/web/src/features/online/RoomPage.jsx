/**
 * RoomPage.jsx — A live game at /play/room/:code.
 *
 * The server is authoritative: this page renders the state it receives, sends
 * the player's moves and never decides legality, clocks or results itself.
 */

import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import BrandMark from '../../app/layout/BrandMark.jsx';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { buildPgn, parseUci } from '../../chess/notation.js';
import { useBoardStrings, useExerciseBoard } from '../../shared/hooks/boards.js';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn, GhostButton, LinkButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Banner, EmptyStateCard, LoadingState, Tag } from '../../shared/ui/feedback.jsx';
import useRoom, { formatClock } from './useRoom.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function PlayerBar({ player, color, clock, active, label }) {
  const { t } = useI18n();
  const low = clock < 20_000;
  return (
    <div className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${active ? 'border-accent bg-accent-soft' : 'border-border bg-surface'}`}>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-secondary text-xl" aria-hidden="true">
        {player?.avatar ?? '❔'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {player ? player.displayName : t('online.waitingPlayer')}{' '}
          {label ? <Tag tone="info">{label}</Tag> : null}
        </p>
        <p className="text-xs text-muted">
          {t(color === 'w' ? 'play.white' : 'play.black')}
          {player ? ` · ${player.rating}${player.provisional ? '?' : ''}` : ''}
        </p>
      </div>
      <span
        className={`rounded-lg px-3 py-1 font-mono text-xl font-bold tabular-nums ${active ? (low ? 'bg-danger text-white' : 'bg-foreground text-background') : 'bg-surface-secondary'}`}
        aria-label={t('online.clock')}
      >
        {formatClock(clock)}
      </span>
    </div>
  );
}

export default function RoomPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { status: authStatus } = useAuth();
  const { toast } = useFeedback();
  const { lab } = useLab();
  const boardStrings = useBoardStrings();
  const authed = authStatus === 'authed';
  const live = useRoom(code, authed);
  const { room, error } = live;

  useEffect(() => {
    document.title = `Shatria · ${code}`;
  }, [code]);

  useEffect(() => {
    if (error) toast(t(`online.err.${error.code}`) === `online.err.${error.code}` ? error.message : t(`online.err.${error.code}`), 'warn');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const myTurn = Boolean(room && room.status === 'active' && room.me && room.turn === room.me);
  const plies = room?.moves.length ?? 0;

  const { hostRef, boardRef } = useExerciseBoard({
    fen: room?.fen || START_FEN,
    flipped: room?.me === 'b',
    mode: 'move',
    strings: boardStrings,
    resetKey: `${plies}:${room?.status}:${room?.me}`,
    onMove: info => live.move(info.uci, plies),
  });

  // Lock the board unless it is my turn; show the last move.
  useEffect(() => {
    const board = boardRef.current;
    if (!board || !room) return;
    const last = room.moves[room.moves.length - 1];
    const parsed = last ? parseUci(last.uci) : null;
    if (parsed) board.visualizer.setLastMove({ from: parsed.from, to: parsed.to });
    if (myTurn) board.unlock();
    else board.lock();
    board.render();
  }, [boardRef, room, myTurn]);

  const pgn = useMemo(() => {
    if (!room || room.status !== 'finished') return '';
    return buildPgn({
      headers: {
        Event: 'Shatria online game',
        White: room.players.w?.displayName ?? 'White',
        Black: room.players.b?.displayName ?? 'Black',
        Result: room.result,
      },
      sans: room.moves.map(move => move.san),
      result: room.result,
    });
  }, [room]);

  const link = `${window.location.origin}/play/room/${code}`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast(t('online.linkCopied'), 'success');
    } catch {
      toast(link, 'info');
    }
  };

  const header = (
    <header className="flex items-center justify-between gap-3">
      <Link to="/" className="flex items-center gap-2.5" aria-label="Shatria">
        <BrandMark className="h-10 w-10" />
        <span className="font-display text-xl font-bold tracking-tight">shatria</span>
      </Link>
      <LinkButton to="/online" variant="secondary" size="sm">{t('online.lobby')}</LinkButton>
    </header>
  );

  if (authStatus === 'loading') return <main className="mx-auto max-w-3xl p-6">{header}<LoadingState label={t('online.loading')} /></main>;

  if (!authed) {
    return (
      <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-6">
        {header}
        <EmptyStateCard
          icon="♟"
          title={t('online.signInTitle')}
          text={t('online.signInText')}
          action={<LinkButton to={`/login?next=${encodeURIComponent(`/play/room/${code}`)}`}>{t('auth.signIn')}</LinkButton>}
        />
      </main>
    );
  }

  if (error?.status === 404 && !room) {
    return (
      <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-6">
        {header}
        <EmptyStateCard icon="🔗" title={t('online.missingTitle')} text={t('online.missingText')} action={<LinkButton to="/online">{t('online.lobby')}</LinkButton>} />
      </main>
    );
  }

  if (!room) return <main className="mx-auto max-w-3xl p-6">{header}<LoadingState label={t('online.loading')} /></main>;

  const me = room.me;
  const bottom = me ?? 'w';
  const top = bottom === 'w' ? 'b' : 'w';
  const finished = room.status === 'finished';
  const result = !finished
    ? null
    : room.result === '1/2-1/2'
      ? 'draw'
      : (room.result === '1-0') === (me === 'w')
        ? me ? 'won' : 'spectated'
        : me ? 'lost' : 'spectated';

  const rows = [];
  for (let i = 0; i < room.moves.length; i += 2) rows.push([room.moves[i]?.san, room.moves[i + 1]?.san]);

  const canJoin = room.status === 'waiting' && !me;
  const drawFromThem = room.drawOffer && me && room.drawOffer !== me;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-4 p-4 sm:p-6">
      {header}

      {room.status === 'waiting' && me && (
        <Banner tone="info" title={t('online.waitingTitle')}>
          <p className="mb-2 text-sm">{t('online.waitingText')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="select-all break-all rounded-md bg-surface-secondary px-2 py-1 text-xs">{link}</code>
            <Btn size="sm" onClick={copyLink}>{t('online.copyLink')}</Btn>
            <GhostButton size="sm" onClick={async () => { if (await live.abort()) navigate('/online'); }}>{t('online.cancel')}</GhostButton>
          </div>
        </Banner>
      )}

      {canJoin && (
        <Banner tone="info" title={t('online.inviteTitle', { name: (room.players.w || room.players.b)?.displayName })}>
          <p className="mb-2 text-sm">{t('online.inviteText', { time: `${room.timeControl.baseMs / 60000}+${room.timeControl.incMs / 1000}` })}</p>
          <Btn onClick={live.join}>{t('online.join')}</Btn>
        </Banner>
      )}

      {room.status === 'aborted' && <Banner tone="warn">{t('online.aborted')}</Banner>}

      {finished && (
        <Banner tone={result === 'won' ? 'success' : result === 'lost' ? 'danger' : 'info'} title={t(`online.result.${result}`)}>
          <p className="text-sm">{t(`online.reason.${room.reason}`)}</p>
          {room.ratingChange && me ? (
            <p className="mt-1 text-sm font-semibold">
              {t(`online.pool.${room.ratingChange.pool}`)}: {room.ratingChange[me].before} → {room.ratingChange[me].after}{' '}
              ({room.ratingChange[me].after - room.ratingChange[me].before >= 0 ? '+' : ''}
              {room.ratingChange[me].after - room.ratingChange[me].before})
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-2">
            <SecondaryButton
              size="sm"
              onClick={() => {
                lab.pendingAnalysisPgn = pgn;
                navigate('/analysis');
              }}
            >
              {t('online.analyse')}
            </SecondaryButton>
            <LinkButton to="/online" size="sm">{t('online.newGame')}</LinkButton>
          </div>
        </Banner>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="mx-auto flex w-full max-w-[560px] flex-col gap-2">
          <PlayerBar
            player={room.players[top]}
            color={top}
            clock={live.remaining(top)}
            active={room.status === 'active' && room.turn === top}
            label={me && me !== top ? t('online.opponent') : null}
          />
          <div ref={hostRef} className="flex justify-center [&_.board-container]:w-full [&_.board]:w-full" />
          <PlayerBar
            player={room.players[bottom]}
            color={bottom}
            clock={live.remaining(bottom)}
            active={room.status === 'active' && room.turn === bottom}
            label={me ? t('online.you') : null}
          />
        </div>

        <Panel
          title={room.status === 'active' ? t(myTurn ? 'online.yourTurn' : me ? 'online.theirTurn' : 'online.spectating') : t('online.moves')}
          subtitle={`${room.timeControl.baseMs / 60000}+${room.timeControl.incMs / 1000} · ${t(`online.pool.${room.pool}`)} · ${t(room.rated ? 'online.ratedTag' : 'online.friendlyTag')} · ${code}`}
        >
          <div className="max-h-72 overflow-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <tbody>
                {rows.length === 0 && (
                  <tr><td className="p-3 text-muted">{t('online.noMoves')}</td></tr>
                )}
                {rows.map((row, index) => (
                  <tr key={index} className="border-b border-border last:border-0">
                    <td className="w-10 px-2 py-1 text-muted">{index + 1}.</td>
                    <td className="px-2 py-1 font-semibold">{row[0]}</td>
                    <td className="px-2 py-1 font-semibold">{row[1] ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {drawFromThem && (
            <div className="mt-3 rounded-lg border border-accent bg-accent-soft p-3">
              <p className="text-sm font-semibold">{t('online.drawOffered')}</p>
              <div className="mt-2 flex gap-2">
                <Btn size="sm" onClick={live.acceptDraw}>{t('online.accept')}</Btn>
                <SecondaryButton size="sm" onClick={live.declineDraw}>{t('online.decline')}</SecondaryButton>
              </div>
            </div>
          )}

          {room.status === 'active' && me && (
            <div className="mt-3 flex flex-wrap gap-2">
              {plies >= 2 ? (
                <>
                  <SecondaryButton size="sm" onClick={live.offerDraw} disabled={room.drawOffer === me}>
                    {room.drawOffer === me ? t('online.drawSent') : t('online.offerDraw')}
                  </SecondaryButton>
                  <GhostButton size="sm" onClick={live.resign}>{t('online.resign')}</GhostButton>
                </>
              ) : (
                <GhostButton size="sm" onClick={async () => { if (await live.abort()) navigate('/online'); }}>{t('online.cancel')}</GhostButton>
              )}
            </div>
          )}
          {!live.connected && room.status === 'active' && <p className="mt-2 text-xs text-warning">{t('online.reconnecting')}</p>}
        </Panel>
      </div>
    </main>
  );
}
