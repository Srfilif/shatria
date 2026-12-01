/**
 * ThemeToggle.jsx — Light/dark switch for the header.
 *
 * The accessible name describes the action; the icon previews the theme that
 * will be applied.
 */

import { useI18n } from '../../../shared/i18n/LocaleContext.jsx';
import { useTheme } from '../../../shared/hooks/theme.js';
import HeaderIconButton from './HeaderIconButton.jsx';
import { MoonIcon, SunIcon } from './icons.jsx';

export default function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const { t } = useI18n();
  const nextTheme = theme === 'light' ? 'dark' : 'light';

  return (
    <HeaderIconButton
      label={t(nextTheme === 'light' ? 'app.themeToLight' : 'app.themeToDark')}
      onClick={toggle}
    >
      {nextTheme === 'dark' ? (
        <MoonIcon className="h-[17px] w-[17px]" />
      ) : (
        <SunIcon className="h-[17px] w-[17px]" />
      )}
    </HeaderIconButton>
  );
}
