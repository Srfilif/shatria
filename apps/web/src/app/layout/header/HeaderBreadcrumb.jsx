/**
 * HeaderBreadcrumb.jsx — Current location in the application.
 *
 * Kept as one interpolated string: it reads naturally, truncates with an
 * ellipsis on narrow screens and stays a single text node for tests and
 * screen readers.
 */

import { useI18n } from '../../../shared/i18n/LocaleContext.jsx';

export default function HeaderBreadcrumb({ section }) {
  const { t } = useI18n();
  const trail = `Shatria / ${t(`app.groups.${section.group}`)} / ${t(section.labelKey)}`;

  return (
    <div className="min-w-0 flex-1">
      <p className="truncate text-[12.5px] font-medium text-muted" title={trail}>
        {trail}
      </p>
    </div>
  );
}
