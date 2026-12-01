/**
 * NotificationBell.jsx — Friend requests, accepted requests and game challenges.
 *
 * Polls the API while signed in and the tab is visible. Opening the panel
 * marks everything as read; the badge shows what arrived since. Hidden for guests.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../../api/client.js';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useI18n } from '../../../shared/i18n/LocaleContext.jsx';
import HeaderIconButton from './HeaderIconButton.jsx';

const POLL_MS = 15_000;

function BellIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
    </svg>
  );
}

export default function NotificationBell() {
  const { t, formatDate } = useI18n();
  const { status } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState({ unread: 0, items: [] });
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const authed = status === 'authed';

  const load = useCallback(async () => {
    try {
      setData(await api.notifications());
    } catch {
      /* the bell is a convenience: stay quiet when the API is unreachable */
    }
  }, []);

  useEffect(() => {
    if (!authed) {
      setData({ unread: 0, items: [] });
      return undefined;
    }
    load();
    const tick = () => document.visibilityState === 'visible' && load();
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [authed, load]);

  useEffect(() => {
    if (!open) return undefined;
    const close = event => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !box.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  if (!authed) return null;

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && data.unread > 0) {
      await api.readNotifications().catch(() => undefined);
      // Keep the items visible as "new" for this opening, but clear the badge.
      setData(current => ({ ...current, unread: 0 }));
    }
  };

  const go = item => {
    setOpen(false);
    if (item.kind === 'challenge') navigate(`/play/room/${item.data.roomCode}`);
    else navigate('/friends');
  };

  const text = item => {
    const name = item.data.fromName || '';
    if (item.kind === 'challenge') {
      return t('notifications.challenge', { name, time: `${Math.round(item.data.baseSec / 60 * 10) / 10}+${item.data.incSec}` });
    }
    return t(item.kind === 'friend_accepted' ? 'notifications.accepted' : 'notifications.request', { name });
  };

  return (
    <div ref={box} className="relative">
      <HeaderIconButton label={data.unread ? t('notifications.withCount', { count: data.unread }) : t('notifications.title')} onClick={toggle} aria-expanded={open} aria-haspopup="true">
        <span className="relative grid place-items-center">
          <BellIcon className="h-[18px] w-[18px]" />
          {data.unread > 0 && (
            <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-accent-foreground">
              {data.unread > 9 ? '9+' : data.unread}
            </span>
          )}
        </span>
      </HeaderIconButton>

      {open && (
        <div role="dialog" aria-label={t('notifications.title')} className="absolute right-0 top-10 z-50 w-80 max-w-[85vw] overflow-hidden rounded-xl border border-border bg-overlay shadow-xl">
          <p className="border-b border-border px-3 py-2 text-sm font-bold">{t('notifications.title')}</p>
          {data.items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted">{t('notifications.empty')}</p>
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-auto">
              {data.items.map(item => (
                <li key={item.id}>
                  <button type="button" onClick={() => go(item)} className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-surface-secondary">
                    <span className="text-xl" aria-hidden="true">{item.data.fromAvatar || '♟'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm">{text(item)}</span>
                      <span className="block text-xs text-muted">
                        {formatDate(item.createdAt)}
                        {item.kind === 'challenge' ? ` · ${t('notifications.accept')}` : ''}
                      </span>
                    </span>
                    {!item.read && <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
