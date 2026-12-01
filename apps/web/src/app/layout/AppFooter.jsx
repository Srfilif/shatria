/**
 * AppFooter.jsx — Closing strip of the application shell.
 *
 * Gives the layout a proper end: brand recap, three high-value shortcuts, the
 * license/version line and a back-to-top action. Links use their own labels
 * (not the sidebar labels) so screen-reader users can tell the two navigation
 * landmarks apart.
 */

import { Link } from 'react-router-dom';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import Brand from './Brand.jsx';

const QUICK_LINKS = [
  { to: '/tactics', labelKey: 'footer.links.tactics' },
  { to: '/play', labelKey: 'footer.links.play' },
  { to: '/analysis', labelKey: 'footer.links.analysis' },
];

function scrollToTop() {
  if (typeof window === 'undefined') return;
  window.scrollTo?.({ top: 0, behavior: 'smooth' });
}

export default function AppFooter() {
  const { t } = useI18n();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-surface/40">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 lg:flex-row lg:items-start lg:justify-between lg:px-8">
        <div className="flex min-w-0 flex-col gap-2">
          <Brand compact />
          <p className="max-w-sm text-xs leading-relaxed text-muted">{t('footer.note')}</p>
        </div>

        <nav aria-label={t('footer.quickLinks')} className="shrink-0">
          <p className="text-[10px] font-bold tracking-widest text-muted uppercase">
            {t('footer.quickLinks')}
          </p>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
            {QUICK_LINKS.map(link => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className="text-muted transition-colors hover:text-foreground"
                >
                  {t(link.labelKey)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex shrink-0 flex-col items-start gap-1 text-xs text-muted lg:items-end">
          <span>© {year} Shatria</span>
          <span>{t('footer.license')} · v2.0</span>
          <button
            type="button"
            onClick={scrollToTop}
            className="mt-1 rounded-md border border-border px-2 py-1 text-[11px] font-semibold transition-colors hover:border-accent/40 hover:text-foreground"
          >
            {t('footer.backToTop')} ↑
          </button>
        </div>
      </div>
    </footer>
  );
}
