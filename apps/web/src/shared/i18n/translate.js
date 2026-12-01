/**
 * translate.js — Owned micro-i18n: nested keys, {var} interpolation and
 * CLDR plural selection through the platform's Intl.PluralRules.
 *
 * Pure and framework-free on purpose: the whole contract is unit-tested
 * without React, and React only consumes it through `useI18n()`.
 *
 * Lookup order for locale `es`: es → en → key itself, so a missing
 * translation degrades to English (and never to a blank string).
 */

export const LOCALES = ['en', 'es'];
export const FALLBACK_LOCALE = 'en';

export function normalizeLocale(value) {
  const code = String(value || '').toLowerCase().split('-')[0];
  return LOCALES.includes(code) ? code : FALLBACK_LOCALE;
}

function readPath(dictionary, key) {
  return key.split('.').reduce((node, part) => (node == null ? node : node[part]), dictionary);
}

function interpolate(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (match, name) =>
    vars[name] == null ? match : String(vars[name]),
  );
}

/**
 * Build `t(key, vars)` over `{ en, es }` dictionaries.
 * With `{ count }` in vars, `key` resolves to `key_<pluralCategory>`
 * (`key_one` / `key_other` for English and Spanish), falling back to `key`.
 */
export function createTranslator(dictionaries, locale) {
  const active = normalizeLocale(locale);
  const chain = [dictionaries[active], dictionaries[FALLBACK_LOCALE]].filter(Boolean);
  const plurals = new Intl.PluralRules(active);

  const find = key => {
    for (const dictionary of chain) {
      const value = readPath(dictionary, key);
      if (value != null) return value;
    }
    return null;
  };

  return function t(key, vars = {}) {
    if (vars.count != null) {
      const category = plurals.select(vars.count);
      const plural = find(`${key}_${category}`) ?? find(`${key}_other`);
      if (plural != null) return interpolate(plural, vars);
    }
    const template = find(key);
    if (template == null) return key;
    return interpolate(template, vars);
  };
}

/** Flat key list of a dictionary (`{ 'a.b': … }`), for parity checks. */
export function flattenKeys(dictionary, prefix = '') {
  const keys = [];
  for (const [name, value] of Object.entries(dictionary)) {
    const key = prefix ? `${prefix}.${name}` : name;
    if (value != null && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...flattenKeys(value, key));
    } else {
      keys.push(key);
    }
  }
  return keys.sort();
}
