/**
 * AppSidebar.jsx — Desktop navigation panel.
 *
 * Owns only the desktop chrome: brand, navigation and account footer. The
 * layout decides when it is mounted, so no media query is duplicated here.
 */

import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import Brand from './Brand.jsx';
import SidebarNav from './SidebarNav.jsx';

export default function AppSidebar() {
  const { t } = useI18n();

  return (
    <aside
      id="sidebar"
      aria-label={t('app.sidebar')}
      className="sticky top-0 flex h-screen w-[17rem] shrink-0 flex-col border-r border-border/60 bg-surface/40 backdrop-blur-xl"
    >
      <div className="shrink-0 px-4 pt-5 pb-4">
        <Brand />
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-3 pb-4">
        <SidebarNav />
      </div>
    </aside>
  );
}
