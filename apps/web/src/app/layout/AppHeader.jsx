/**
 * AppHeader.jsx — Sticky application navbar.
 *
 * The header owns only the row: mobile menu trigger, breadcrumb, global search,
 * locale/theme controls and the account menu. Each action is a focused
 * component, so this file stays a readable composition.
 */

import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import HeaderActions from './header/HeaderActions.jsx';
import HeaderBreadcrumb from './header/HeaderBreadcrumb.jsx';
import HeaderIconButton from './header/HeaderIconButton.jsx';
import { MenuIcon } from './header/icons.jsx';
import NavbarSearch from './header/NavbarSearch.jsx';
import NotificationBell from './header/NotificationBell.jsx';
import ProfileMenu from './header/ProfileMenu.jsx';

export default function AppHeader({ section, isMobile, onOpenNav }) {
  const { t } = useI18n();

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl">
      <div className="flex h-14 items-center gap-2 px-3 sm:px-4 lg:px-6">
        {isMobile ? (
          <HeaderIconButton label={t('app.openNav')} onClick={onOpenNav}>
            <MenuIcon className="h-[18px] w-[18px]" />
          </HeaderIconButton>
        ) : null}

        <HeaderBreadcrumb section={section} />

        <div className="flex shrink-0 items-center gap-2">
          <NavbarSearch isMobile={isMobile} />
          <NotificationBell />
          <HeaderActions />
          <span aria-hidden="true" className="mx-0.5 hidden h-4 w-px bg-border/70 sm:block" />
          <ProfileMenu />
        </div>
      </div>
    </header>
  );
}
