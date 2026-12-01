/**
 * LocaleContext.jsx — Locale state, translation and locale-aware formatting.
 *
 * `useI18n()` is the only seam features need:
 *   locale / setLocale(code)   — 'en' | 'es', persisted, reflected on <html lang>
 *   t(key, vars)               — nested keys, {var} interpolation, {count} plurals
 *   formatDate / relativeTime / formatPercent — Intl-based, locale-bound
 *
 * Detection order: stored choice → browser language → English. React Aria is
 * wrapped in a matching I18nProvider so its internal strings follow the app.
 */

import { I18nProvider as AriaI18nProvider } from 'react-aria-components';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createTranslator, FALLBACK_LOCALE, normalizeLocale } from './translate.js';
import { en } from './locales/en.js';
import { es } from './locales/es.js';
import { readLocalStorage, writeLocalStorage } from '../lib/storage.js';

const LOCALE_KEY = 'chess-ai-lab.locale';
const dictionaries = { en, es };

function detectLocale() {
  const stored = readLocalStorage(LOCALE_KEY);
  if (stored) return normalizeLocale(stored);
  if (typeof navigator !== 'undefined' && navigator.language) return normalizeLocale(navigator.language);
  return FALLBACK_LOCALE;
}

const LocaleContext = createContext(null);

export function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState(detectLocale);

  const setLocale = useCallback(code => {
    const next = normalizeLocale(code);
    setLocaleState(next);
    writeLocalStorage(LOCALE_KEY, next);
  }, []);

  const api = useMemo(() => buildApi(locale, setLocale), [locale, setLocale]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = api.t('app.title');
    document.querySelector('meta[name="description"]')?.setAttribute('content', api.t('app.description'));
  }, [locale, api]);

  return (
    <LocaleContext.Provider value={api}>
      <AriaI18nProvider locale={locale}>{children}</AriaI18nProvider>
    </LocaleContext.Provider>
  );
}

export function useI18n() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useI18n must be used inside <LocaleProvider>');
  return value;
}

function buildApi(locale, setLocale) {
  const t = createTranslator(dictionaries, locale);

  const formatDate = iso => {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
  };

  const relativeTime = iso => {
    if (!iso) return '—';
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) return '—';
    const diff = Date.now() - then;
    const minutes = Math.round(diff / 60000);
    if (minutes < 1) return t('time.now');
    if (minutes < 60) return t('time.minutesAgo', { count: minutes });
    const hours = Math.round(minutes / 60);
    if (hours < 24) return t('time.hoursAgo', { count: hours });
    const days = Math.round(hours / 24);
    if (days < 7) return t('time.daysAgo', { count: days });
    return formatDate(iso);
  };

  const formatPercent = (ratio, digits = 0) =>
    new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: digits }).format(ratio);

  return { locale, setLocale, t, formatDate, relativeTime, formatPercent };
}
