/**
 * OnlinePage.jsx — Online lobby: start a game and share its link, join by code,
 * resume open games. Needs an account (the server records each player's games).
 */

import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Btn, LinkButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Banner, EmptyStateCard, LoadingState, Tag } from '../../shared/ui/feedback.jsx';
import { TextInput, ToggleInput } from '../../shared/ui/fields.jsx';
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';

const PRESETS = [
  { id: '3+2', baseSec: 180, incSec: 2 },
  { id: '5+3', baseSec: 300, incSec: 3 },
  { id: '10+0', baseSec: 600, incSec: 0 },
  { id: '15+10', baseSec: 900, incSec: 10 },
  { id: '30+0', baseSec: 1800, incSec: 0 },
];
const COLORS = [['random', 'online.colorRandom'], ['w', 'online.colorWhite'], ['b', 'online.colorBlack']];

export default function OnlinePage() {
  const { t } = useI18n();
  const { status } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const friendId = params.get('friend');
  const [friend, setFriend] = useState(null);
  const [preset, setPreset] = useState('10+0');
  const [color, setColor] = useState('random');
  const [rated, setRated] = useState(true);
  const [code, setCode] = useState('');
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status !== 'authed') return;
    api.myRooms().then(res => setOpen(res.rooms)).catch(() => setOpen([]));
  }, [status]);

  useEffect(() => {
    if (status !== 'authed' || !friendId) return;
    api.friends().then(res => setFriend(res.friends.find(f => f.id === friendId)?.user ?? null)).catch(() => undefined);
  }, [status, friendId]);

  if (status === 'loading') return <LoadingState label={t('online.loading')} />;
  if (status !== 'authed') {
    return (
      <Stack>
        <PageHeader title={t('online.title')} subtitle={t('online.subtitle')} />
        <EmptyStateCard
          icon="♟"
          title={t('online.signInTitle')}
          text={t('online.signInText')}
          action={<LinkButton to="/login?next=%2Fonline">{t('auth.signIn')}</LinkButton>}
        />
      </Stack>
    );
  }

  const create = async () => {
    setBusy(true);
    setError('');
    const chosen = PRESETS.find(p => p.id === preset) || PRESETS[2];
    try {
      const body = { color, baseSec: chosen.baseSec, incSec: chosen.incSec, rated };
      const room = friend ? await api.challengeFriend(friendId, body) : await api.createRoom(body);
      navigate(`/play/room/${room.code}`);
    } catch (err) {
      setError(t(`online.err.${err.code}`) === `online.err.${err.code}` ? err.message : t(`online.err.${err.code}`));
    } finally {
      setBusy(false);
    }
  };

  const joinByCode = event => {
    event.preventDefault();
    const clean = code.trim().toUpperCase().replace(/^.*\/play\/room\//, '');
    if (/^[A-Z0-9]{6}$/.test(clean)) navigate(`/play/room/${clean}`);
    else setError(t('online.err.room_not_found'));
  };

  return (
    <Stack>
      <PageHeader title={t('online.title')} subtitle={t('online.subtitle')} />
      {error ? <Banner tone="danger">{error}</Banner> : null}
      {friend ? <Banner tone="info" title={t('online.challengeTitle', { name: friend.displayName })}>{t('online.challengeText', { name: friend.displayName })}</Banner> : null}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={t('online.createTitle')} subtitle={t('online.createHint')}>
          <div className="flex flex-col gap-4">
            <div>
              <p className="mb-1.5 text-sm font-semibold">{t('online.time')}</p>
              <div role="group" aria-label={t('online.time')} className="flex flex-wrap gap-1.5">
                {PRESETS.map(p => (
                  <Btn key={p.id} size="sm" variant={preset === p.id ? 'primary' : 'secondary'} onClick={() => setPreset(p.id)} aria-pressed={preset === p.id}>
                    {p.id}
                  </Btn>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-semibold">{t('online.colour')}</p>
              <div role="group" aria-label={t('online.colour')} className="flex flex-wrap gap-1.5">
                {COLORS.map(([id, key]) => (
                  <Btn key={id} size="sm" variant={color === id ? 'primary' : 'secondary'} onClick={() => setColor(id)} aria-pressed={color === id}>
                    {t(key)}
                  </Btn>
                ))}
              </div>
            </div>
            <ToggleInput label={t('online.rated')} hint={t('online.ratedHint')} checked={rated} onChange={setRated} />
            <div>
              <Btn onClick={create} disabled={busy}>{friend ? t('online.challengeSend', { name: friend.displayName }) : t('online.create')}</Btn>
            </div>
          </div>
        </Panel>

        <Panel title={t('online.joinTitle')} subtitle={t('online.joinHint')}>
          <form onSubmit={joinByCode} className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1 basis-40">
              <TextInput label={t('online.code')} value={code} onChange={setCode} placeholder="K7MQ4X" maxLength={60} />
            </div>
            <SecondaryButton type="submit" disabled={code.trim().length < 6}>{t('online.join')}</SecondaryButton>
          </form>
        </Panel>
      </div>

      <Panel title={t('online.openTitle')}>
        {open === null ? (
          <LoadingState label={t('online.loading')} />
        ) : open.length ? (
          <ul className="divide-y divide-border">
            {open.map(room => {
              const opponent = room.players[room.me === 'w' ? 'b' : 'w'];
              return (
                <li key={room.code} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="font-mono text-sm">{room.code}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{opponent ? opponent.displayName : t('online.waitingPlayer')}</span>
                  <Tag tone={room.status === 'active' ? 'success' : 'muted'}>{t(`online.status.${room.status}`)}</Tag>
                  <Link to={`/play/room/${room.code}`} className="text-sm font-semibold text-accent hover:underline">{t('online.open')}</Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t('online.noOpen')}</p>
        )}
      </Panel>
    </Stack>
  );
}
