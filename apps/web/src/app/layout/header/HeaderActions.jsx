/**
 * HeaderActions.jsx — Locale and theme controls, visually grouped.
 */

import LocaleSwitcher from './LocaleSwitcher.jsx';
import ThemeToggle from './ThemeToggle.jsx';

export default function HeaderActions() {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <LocaleSwitcher />
      <span aria-hidden="true" className="mx-1 h-4 w-px bg-border/70" />
      <ThemeToggle />
    </div>
  );
}
