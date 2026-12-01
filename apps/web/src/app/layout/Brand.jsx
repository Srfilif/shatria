/**
 * Brand.jsx — Product lockup shared by the sidebar, mobile drawer and footer.
 *
 * Uses the Shatria queen mark and the lowercase wordmark. The brand is
 * deliberately not a link: the sidebar already exposes the dashboard in the
 * navigation.
 */

import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import BrandMark from './BrandMark.jsx';

export default function Brand() {
  const { t } = useI18n();

  return (
    <div className="flex items-center gap-2.5 px-1">
      <BrandMark className="h-10 w-10 shrink-0" />
      <div className="min-w-0">
        <p className="font-display text-[20px] leading-none font-bold tracking-tight whitespace-nowrap">
          shatria
        </p>
        <p className="mt-1 text-[9.5px] font-medium tracking-[0.18em] text-muted uppercase">
          {t('app.tagline')}
        </p>
      </div>
    </div>
  );
}
