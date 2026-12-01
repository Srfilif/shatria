/**
 * MobileDrawer.jsx — Off-canvas navigation for small screens.
 *
 * React Aria (through HeroUI) owns focus trapping, Escape handling and focus
 * restoration. The dialog is labelled with the same "Sections" string used by
 * the sidebar so both navigation surfaces are announced consistently.
 */

import { Drawer } from '@heroui/react';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import Brand from './Brand.jsx';
import SidebarNav from './SidebarNav.jsx';

export default function MobileDrawer({ state, onNavigate }) {
  const { t } = useI18n();

  return (
    <Drawer state={state}>
      <Drawer.Backdrop>
        <Drawer.Content placement="left" className="w-[19rem] max-w-[88vw] border-r border-border/60 bg-background">
          <Drawer.Dialog aria-label={t('app.sections')} className="flex h-full flex-col">
            <div className="flex shrink-0 items-center justify-between px-4 pt-4 pb-3">
              <Brand compact />
              <Drawer.CloseTrigger aria-label={t('app.closeNav')} />
            </div>
            <div className="flex min-h-0 flex-1 flex-col px-3 pb-4">
              <SidebarNav onNavigate={onNavigate} />
            </div>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </Drawer>
  );
}
