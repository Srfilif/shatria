/**
 * AppLayout.jsx — Application shell composition root.
 *
 * React Router owns the URL; this component owns the responsive chrome and
 * hands the routed page to <Outlet />. Each region (sidebar, header, footer,
 * drawer) is a focused component under `layout/`, so this file only decides
 * which regions exist, where the outlet lives and how route changes behave.
 */

import { ToastProvider, useOverlayState } from '@heroui/react';
import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useMediaQuery } from '../shared/hooks/media.js';
import { useI18n } from '../shared/i18n/LocaleContext.jsx';
import { sectionForPath } from './routes.jsx';
import AppFooter from './layout/AppFooter.jsx';
import AppHeader from './layout/AppHeader.jsx';
import AppSidebar from './layout/AppSidebar.jsx';
import MobileDrawer from './layout/MobileDrawer.jsx';
import PanelErrorBoundary from './PanelErrorBoundary.jsx';

const MOBILE_QUERY = '(max-width: 1023px)';

export default function AppLayout() {
  const location = useLocation();
  const section = sectionForPath(location.pathname);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const { t } = useI18n();
  const drawer = useOverlayState();

  useEffect(() => {
    drawer.close();
    // Route changes are the only reason to close the drawer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  return (
    <div id="app" className="flex min-h-screen">
      <a className="skip-link" href="#content">
        {t('app.skipLink')}
      </a>

      {isMobile ? (
        <MobileDrawer state={drawer} onNavigate={() => drawer.close()} />
      ) : (
        <AppSidebar />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          section={section}
          isMobile={isMobile}
          onOpenNav={() => drawer.open()}
        />

        <main id="main" className="flex min-w-0 flex-1 flex-col">
          <section
            id="content"
            tabIndex={-1}
            className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 outline-none lg:px-8 lg:py-8"
          >
            <PanelErrorBoundary key={section.id}>
              <Outlet />
            </PanelErrorBoundary>
          </section>

          <AppFooter />
        </main>
      </div>

      <ToastProvider placement="bottom" />
    </div>
  );
}
