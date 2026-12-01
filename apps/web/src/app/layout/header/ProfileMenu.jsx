/**
 * ProfileMenu.jsx — Account entry point in the navbar.
 *
 * Guests get a single sign-in shortcut. Signed-in learners get a dropdown with
 * identity, profile, shop/wallet and sign-out. HeroUI's Dropdown (React Aria
 * Menu) owns focus management, typeahead and Escape handling.
 */

import { Dropdown, Label, Separator } from '@heroui/react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useI18n } from '../../../shared/i18n/LocaleContext.jsx';
import {
  BagIcon,
  ChevronDownIcon,
  CoinsIcon,
  LogOutIcon,
  UserIcon,
} from './icons.jsx';

export default function ProfileMenu() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { status, user, account, signOut } = useAuth();

  if (status === 'loading') {
    return <div aria-hidden="true" className="h-8 w-8 animate-pulse rounded-full bg-surface" />;
  }

  if (status !== 'authed') {
    return (
      <Link
        to="/login"
        aria-label={t('auth.signIn')}
        title={t('auth.signIn')}
        className="flex h-8 items-center gap-1.5 rounded-full border border-border/60 bg-surface/40 px-2 text-[11px] font-semibold text-muted transition-colors hover:border-accent/40 hover:text-foreground"
      >
        <UserIcon className="h-4 w-4" />
        <span className="hidden sm:inline">{t('auth.signIn')}</span>
      </Link>
    );
  }

  const handleAction = key => {
    if (key === 'profile') navigate('/profile');
    if (key === 'shop') navigate('/shop');
    if (key === 'sign-out') signOut();
  };

  return (
    <Dropdown>
      <Dropdown.Trigger
        aria-label={t('auth.openAccountMenu')}
        className="flex h-8 items-center gap-1.5 rounded-full border border-border/60 bg-surface/40 py-0.5 pr-1.5 pl-0.5 text-muted transition-colors hover:border-accent/40 hover:text-foreground"
      >
        <span
          aria-hidden="true"
          className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-accent/25 to-accent/5 text-sm ring-1 ring-border"
        >
          {user.avatar}
        </span>
        <span className="hidden max-w-24 truncate text-[11px] font-semibold sm:inline">
          {user.displayName}
        </span>
        <ChevronDownIcon className="hidden h-3 w-3 sm:block" />
      </Dropdown.Trigger>

      <Dropdown.Popover
        placement="bottom end"
        // The trigger sits inside the 56px header; this offset clears the
        // header's bottom border so the menu never clips its edge.
        offset={16}
        className="min-w-[250px] rounded-xl border border-border/70 bg-surface p-1 shadow-2xl"
      >
        <div className="px-2.5 pt-2 pb-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent/25 to-accent/5 text-base ring-1 ring-border"
            >
              {user.avatar}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-semibold">{user.displayName}</p>
              <p className="truncate text-[10.5px] text-muted">{user.email}</p>
            </div>
          </div>
        </div>

        <Dropdown.Menu onAction={handleAction}>
          <Dropdown.Item id="profile" textValue={t('nav.profile')}>
            <UserIcon className="h-4 w-4 shrink-0 text-muted" />
            <Label>{t('nav.profile')}</Label>
          </Dropdown.Item>

          <Dropdown.Item id="shop" textValue={t('nav.shop')}>
            <BagIcon className="h-4 w-4 shrink-0 text-muted" />
            <Label>{t('nav.shop')}</Label>
            <span className="ml-auto flex items-center gap-1 text-[10.5px] font-semibold text-muted">
              <CoinsIcon className="h-3 w-3" />
              <span className="font-mono">{account.coins}</span>
            </span>
          </Dropdown.Item>

          <Separator />

          <Dropdown.Item id="sign-out" variant="danger" textValue={t('auth.signOut')}>
            <LogOutIcon className="h-4 w-4 shrink-0" />
            <Label>{t('auth.signOut')}</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
