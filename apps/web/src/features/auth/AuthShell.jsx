/**
 * AuthShell.jsx — Standalone layout for the account recovery pages, so they
 * keep the same look as the sign-in page without duplicating the markup.
 */

import { Link } from 'react-router-dom';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import BrandMark from '../../app/layout/BrandMark.jsx';

export default function AuthShell({ title, subtitle, children }) {
  const { t } = useI18n();
  return (
    <main className="grid min-h-screen place-items-center bg-background p-4">
      <div className="w-full max-w-md">
        <Link to="/login" className="mb-4 inline-flex items-center gap-2 text-sm text-muted hover:text-foreground">
          {t('auth.back')}
        </Link>
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-xl">
          <div className="flex items-center gap-3">
            <BrandMark className="h-12 w-12" />
            <div>
              <h1 className="text-xl font-extrabold tracking-tight">{title}</h1>
              {subtitle ? <p className="text-xs text-muted">{subtitle}</p> : null}
            </div>
          </div>
          <div className="mt-5">{children}</div>
        </div>
      </div>
    </main>
  );
}
