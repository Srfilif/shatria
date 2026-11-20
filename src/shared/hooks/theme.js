/**
 * theme.js — Theme state shared by the shell and every page.
 *
 * Persists under the historic `chess-ai-lab.theme` key and applies both the
 * `.dark` class (HeroUI/Tailwind) and `data-theme` (board CSS) so the whole
 * app — including the framework-free visualizers — follows one switch.
 */

import { useCallback, useEffect, useState } from 'react';
import { readLocalStorage, writeLocalStorage } from '../lib/storage.js';

const THEME_KEY = 'chess-ai-lab.theme';

function readTheme() {
  return readLocalStorage(THEME_KEY, 'dark');
}

function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme !== 'light');
  document.documentElement.classList.toggle('light', theme === 'light');
  document.documentElement.dataset.theme = theme;
}

export function useTheme() {
  const [theme, setTheme] = useState(readTheme);

  useEffect(() => {
    applyTheme(theme);
    writeLocalStorage(THEME_KEY, theme);
  }, [theme]);

  const toggle = useCallback(() => {
    setTheme(value => (value === 'light' ? 'dark' : 'light'));
  }, []);

  return { theme, setTheme, toggle };
}
