/**
 * i18n.test.jsx — Unit tests for the translator, dictionary parity, dynamic
 * key coverage from domain data, and locale switching in the real app.
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../src/app/App.jsx';
import { createTranslator, flattenKeys, LOCALES, normalizeLocale } from '../src/shared/i18n/translate.js';
import { en } from '../src/shared/i18n/locales/en.js';
import { es } from '../src/shared/i18n/locales/es.js';
import { ACHIEVEMENTS, MISSION_TEMPLATES } from '../src/platform/gamification.js';
import { BOT_LEVELS } from '../src/ai/botLevels.js';
import { CLASSIFICATIONS } from '../src/analysis/analyzer.js';
import { FEATURE_LABELS } from '../src/chess/board.js';
import { PUZZLES, THEMES } from '../src/platform/tactics.js';
import { DEFAULT_REWARDS, rewardEntries } from '../src/ai/rewardSystem.js';
import { PUZZLE_OVERRIDES_ES } from '../src/shared/i18n/content/puzzles.es.js';
import { LESSON_OVERRIDES_EN } from '../src/shared/i18n/content/lessons.en.js';
import { LESSONS } from '../src/data/lessons.js';
import { localizeLesson, localizePuzzle } from '../src/shared/i18n/content.js';

describe('createTranslator', () => {
  const dictionaries = {
    en: { hello: 'Hello {name}', items_one: '{count} item', items_other: '{count} items' },
    es: { hello: 'Hola {name}' },
  };

  it('interpolates variables', () => {
    expect(createTranslator(dictionaries, 'en')('hello', { name: 'Ada' })).toBe('Hello Ada');
    expect(createTranslator(dictionaries, 'es')('hello', { name: 'Ada' })).toBe('Hola Ada');
  });

  it('selects plurals per locale', () => {
    const t = createTranslator(dictionaries, 'en');
    expect(t('items', { count: 1 })).toBe('1 item');
    expect(t('items', { count: 5 })).toBe('5 items');
  });

  it('falls back es → en → key', () => {
    const t = createTranslator(dictionaries, 'es');
    expect(t('items', { count: 2 })).toBe('2 items');
    expect(t('missing.key')).toBe('missing.key');
  });

  it('normalizes locale codes', () => {
    expect(normalizeLocale('es-ES')).toBe('es');
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale('fr')).toBe('en');
    expect(normalizeLocale('')).toBe('en');
    expect(LOCALES).toEqual(['en', 'es']);
  });
});

describe('dictionary parity', () => {
  it('has identical key sets in en and es', () => {
    const enKeys = flattenKeys(en);
    const esKeys = flattenKeys(es);
    expect(esKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThan(400);
  });
});

describe('dynamic key coverage', () => {
  const has = (locale, key) =>
    key.split('.').reduce((node, part) => (node == null ? node : node[part]), locale) != null;

  it('covers every bot level', () => {
    for (const level of BOT_LEVELS) {
      for (const locale of [en, es]) {
        expect(has(locale, `bots.${level.id}.name`), `bots.${level.id}.name`).toBe(true);
        expect(has(locale, `bots.${level.id}.description`), `bots.${level.id}.description`).toBe(true);
      }
    }
  });

  it('covers every move classification', () => {
    for (const key of Object.keys(CLASSIFICATIONS)) {
      for (const locale of [en, es]) {
        expect(has(locale, `classes.${key}.label`), `classes.${key}.label`).toBe(true);
        expect(has(locale, `classes.${key}.description`), `classes.${key}.description`).toBe(true);
      }
    }
  });

  it('covers every tactics theme', () => {
    for (const theme of THEMES) {
      for (const locale of [en, es]) {
        expect(has(locale, `tactics.themes.${theme.id}`), `tactics.themes.${theme.id}`).toBe(true);
      }
    }
  });

  it('covers every feature label index', () => {
    for (let index = 0; index < FEATURE_LABELS.length; index++) {
      for (const locale of [en, es]) {
        expect(has(locale, `features.${index}`), `features.${index}`).toBe(true);
      }
    }
  });

  it('covers every reward entry', () => {
    for (const entry of rewardEntries(DEFAULT_REWARDS)) {
      for (const locale of [en, es]) {
        expect(has(locale, `rewards.${entry.key}`), `rewards.${entry.key}`).toBe(true);
      }
    }
  });

  it('covers every achievement and mission', () => {
    for (const achievement of ACHIEVEMENTS) {
      for (const locale of [en, es]) {
        expect(has(locale, `achievements.${achievement.id}.title`)).toBe(true);
        expect(has(locale, `achievements.${achievement.id}.description`)).toBe(true);
      }
    }
    for (const mission of MISSION_TEMPLATES) {
      for (const locale of [en, es]) {
        expect(has(locale, `missions.${mission.id}.title`)).toBe(true);
      }
    }
  });
});

describe('content overrides', () => {
  it('localizes every puzzle to Spanish', () => {
    for (const puzzle of PUZZLES) {
      const localized = localizePuzzle(puzzle, 'es');
      expect(localized.title, puzzle.id).toBeTruthy();
      expect(localized.themeLabel, puzzle.id).toBeTruthy();
      expect(localized.hints.length, puzzle.id).toBe(puzzle.hints.length);
      expect(localized.explanation, puzzle.id).toBeTruthy();
      expect(localized.fen, puzzle.id).toBe(puzzle.fen);
      expect(localized.solution, puzzle.id).toBe(puzzle.solution);
    }
    expect(Object.keys(PUZZLE_OVERRIDES_ES)).toHaveLength(PUZZLES.length);
  });

  it('localizes every AI lesson to English', () => {
    for (const lesson of LESSONS) {
      const localized = localizeLesson(lesson, 'en');
      expect(localized.title, lesson.id).toBeTruthy();
      expect(localized.summary, lesson.id).toBeTruthy();
      expect(localized.body, lesson.id).toBeTruthy();
      expect(localized.demo, lesson.id).toBe(lesson.demo);
    }
    expect(Object.keys(LESSON_OVERRIDES_EN)).toHaveLength(LESSONS.length);
  });

  it('falls back to authored text without overrides', () => {
    expect(localizePuzzle(PUZZLES[0], 'en')).toBe(PUZZLES[0]);
    expect(localizeLesson(LESSONS[0], 'es')).toBe(LESSONS[0]);
  });
});

describe('locale switching', () => {
  async function waitForPage() {
    const { waitForElementToBeRemoved } = await import('@testing-library/react');
    const loading = screen.queryByText(/Loading section…|Cargando sección…/);
    if (loading) await waitForElementToBeRemoved(loading, { timeout: 15000 });
  }

  it('switches the whole shell to Spanish and persists the choice', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );
    await waitForPage();

    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByRole('link', { name: /Dashboard/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'es' }));
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Panel/ })).toBeInTheDocument();
    });
    expect(document.documentElement.lang).toBe('es');
    expect(localStorage.getItem('chess-ai-lab.locale')).toBe('es');
    expect(screen.getByText('Tu entrenamiento de ajedrez de hoy')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'en' }));
    await waitFor(() => {
      expect(screen.getByText('Your chess training today')).toBeInTheDocument();
    });
    expect(localStorage.getItem('chess-ai-lab.locale')).toBe('en');
  });

  it('detects Spanish from the browser when nothing is stored', async () => {
    localStorage.clear();
    Object.defineProperty(window.navigator, 'language', { value: 'es-ES', configurable: true });
    render(
      <MemoryRouter initialEntries={['/tactics']}>
        <App />
      </MemoryRouter>,
    );
    await waitForPage();
    expect(screen.getByText('Entrenador de táctica')).toBeInTheDocument();

    Object.defineProperty(window.navigator, 'language', { value: 'en-US', configurable: true });
    localStorage.clear();
  });
});
