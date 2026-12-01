/**
 * LocaleSwitcher.jsx — Compact EN/ES segmented control.
 */

import { useI18n } from '../../../shared/i18n/LocaleContext.jsx';

export default function LocaleSwitcher() {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t('app.language')}
      className="flex h-7 items-center rounded-lg bg-surface/60 p-0.5 ring-1 ring-border/60"
    >
      {['en', 'es'].map(code => (
        <button
          key={code}
          type="button"
          aria-pressed={locale === code}
          onClick={() => setLocale(code)}
          className={`h-6 rounded-md px-1.5 text-[10px] font-bold tracking-wide uppercase transition-colors ${
            locale === code
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted hover:text-foreground'
          }`}
        >
          {code}
        </button>
      ))}
    </div>
  );
}
