/**
 * AppLayout.jsx — Application shell: sidebar, header and mobile drawer.
 *
 * React Router owns the URL; this component owns the responsive chrome and
 * hands the routed page to <Outlet />. Navigation is a plain list of router
 * links; the mobile drawer and toasts come from HeroUI.
 */

import { Drawer, ToastProvider, useOverlayState } from '@heroui/react';
import { Fragment, useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { SECTIONS, sectionForPath } from './routes.jsx';
import { useMediaQuery } from '../shared/hooks/media.js';
import { useTheme } from '../shared/hooks/theme.js';
import { useI18n } from '../shared/i18n/LocaleContext.jsx';
import { IconButton } from '../shared/ui/buttons.jsx';
import PanelErrorBoundary from './PanelErrorBoundary.jsx';

export default function AppLayout() {
  const location = useLocation();
  const section = sectionForPath(location.pathname);
  const isMobile = useMediaQuery('(max-width: 1023px)');
  const { theme, toggle } = useTheme();
  const { t } = useI18n();
  const drawer = useOverlayState();

  useEffect(() => {
    drawer.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  return (
    <div id="app" className="flex min-h-screen">
      <a className="skip-link" href="#content">
        {t('app.skipLink')}
      </a>

      {!isMobile && (
        <aside id="sidebar" aria-label={t('app.sidebar')} className="sticky top-0 flex h-screen w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-border bg-surface/80 p-4 backdrop-blur">
          <Brand />
          <SidebarNav onNavigate={null} />
          <div className="mt-auto flex items-center justify-between border-t border-border pt-3">
            <span className="text-[10px] tracking-widest text-muted uppercase">Chess AI Lab</span>
            <span className="rounded-full border border-border px-2 py-0.5 text-[10px] tracking-wider text-muted uppercase">
              v2.0
            </span>
          </div>
        </aside>
      )}

      {isMobile && (
        <Drawer state={drawer}>
          <Drawer.Backdrop>
            <Drawer.Content placement="left" className="w-72 max-w-[86vw]">
              <Drawer.Dialog aria-label={t('app.sections')} className="flex h-full flex-col gap-4 p-4">
                <div className="flex items-center justify-between gap-2">
                  <Brand compact />
                  <Drawer.CloseTrigger aria-label={t('app.closeNav')} />
                </div>
                <SidebarNav onNavigate={() => drawer.close()} />
              </Drawer.Dialog>
            </Drawer.Content>
          </Drawer.Backdrop>
        </Drawer>
      )}

      <main className="flex min-w-0 flex-1 flex-col" id="main">
        <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-border bg-background/80 px-4 py-2.5 backdrop-blur lg:px-6">
          {isMobile && (
            <IconButton label={t('app.openNav')} variant="secondary" onClick={() => drawer.open()}>
              ☰
            </IconButton>
          )}
          <div className="min-w-0 flex-1 truncate text-[13px] font-semibold text-muted">
            Chess AI Lab / {t(`app.groups.${section.group}`)} / {t(section.labelKey)}
          </div>
          <div className="flex items-center gap-2">
            <LocaleSwitcher />
            <IconButton
              label={t(theme === 'light' ? 'app.themeToDark' : 'app.themeToLight')}
              variant="secondary"
              onClick={toggle}
            >
              {theme === 'light' ? '🌙' : '☀️'}
            </IconButton>
          </div>
        </header>

        <section id="content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 p-4 outline-none lg:p-6">
          <PanelErrorBoundary key={section.id}>
            <Outlet />
          </PanelErrorBoundary>
        </section>
      </main>

      <ToastProvider placement="bottom" />
    </div>
  );
}

function Brand({ compact = false }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-2.5 px-1">
      <div
        aria-hidden="true"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-400 via-indigo-400 to-purple-400 text-xl text-slate-950"
      >
        ♟
      </div>
      <div className="min-w-0">
        <p className={`${compact ? 'text-base' : 'text-lg'} leading-tight font-bold tracking-tight whitespace-nowrap`}>
          Chess AI Lab
        </p>
        <p className="text-[10px] tracking-[0.18em] text-muted uppercase">{t('app.tagline')}</p>
      </div>
    </div>
  );
}

function LocaleSwitcher() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div role="group" aria-label={t('app.language')} className="flex items-center rounded-lg border border-border p-0.5">
      {['en', 'es'].map(code => (
        <button
          key={code}
          type="button"
          aria-pressed={locale === code}
          onClick={() => setLocale(code)}
          className={`rounded-md px-2 py-1 text-xs font-bold uppercase transition-colors ${
            locale === code ? 'bg-accent/15 text-accent' : 'text-muted hover:text-foreground'
          }`}
        >
          {code}
        </button>
      ))}
    </div>
  );
}

function SidebarNav({ onNavigate }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t('app.sections')} className="flex-1">
      <ul className="flex flex-col gap-0.5">
        {SECTIONS.map((item, index) => (
          <Fragment key={item.id}>
            {index === 0 || SECTIONS[index - 1].group !== item.group ? (
              <li data-nav-group aria-hidden="true" className="px-2 pt-3 pb-1 text-[10px] font-bold tracking-widest text-muted uppercase first:pt-0">
                {t(`app.groups.${item.group}`)}
              </li>
            ) : null}
            <li>
              <NavLink
                to={item.path}
                end={item.path === '/'}
                onClick={onNavigate ?? undefined}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg border border-transparent px-2.5 py-2 text-[13.5px] font-medium transition-colors ${
                    isActive
                      ? 'border-accent/30 bg-accent/10 text-foreground'
                      : 'text-muted hover:border-border hover:bg-surface hover:text-foreground'
                  }`
                }
              >
                <span className="w-5 shrink-0 text-center text-[17px]" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{t(item.labelKey)}</span>
              </NavLink>
            </li>
          </Fragment>
        ))}
      </ul>
    </nav>
  );
}
