/**
 * app.shell.test.jsx — React Router shell + HeroUI chrome + every section.
 *
 * Covers navigation metadata, the responsive shell (sidebar/drawer), theme
 * persistence, the 404 page, one real interaction per key section, and a
 * render pass over all fifteen routes.
 */

import { render, screen, waitFor, waitForElementToBeRemoved, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../src/app/App.jsx';
import { NAV_GROUPS, SECTIONS, pathFor, sectionForPath } from '../src/app/routes.jsx';

function renderAt(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const setViewport = width => {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  window.dispatchEvent(new Event('resize'));
};

/** Lazy pages show one loading state; wait until the real page takes over. */
async function waitForPage() {
  const loading = screen.queryByText('Loading section…');
  if (loading) await waitForElementToBeRemoved(loading, { timeout: 15000 });
}

describe('routes metadata', () => {
  it('keeps ids, paths and groups unique and known', () => {
    expect(new Set(SECTIONS.map(section => section.id)).size).toBe(SECTIONS.length);
    expect(new Set(SECTIONS.map(section => section.path)).size).toBe(SECTIONS.length);
    for (const section of SECTIONS) expect(NAV_GROUPS).toContain(section.group);
    expect(pathFor('academy')).toBe('/academy');
    expect(pathFor('chess')).toBe('/play');
    expect(pathFor('unknown')).toBe('/');
  });

  it('maps URLs back to sections, including deep paths', () => {
    expect(sectionForPath('/').id).toBe('dashboard');
    expect(sectionForPath('/academy').id).toBe('academy');
    expect(sectionForPath('/tactics/42').id).toBe('tactics');
    expect(sectionForPath('/does-not-exist').id).toBe('dashboard');
  });
});

describe('staff-only routes', () => {
  it('sends a guest from /admin to the sign-in page', async () => {
    renderAt('/admin');
    await waitForPage();

    expect(await screen.findByRole('heading', { name: 'Your account' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Admin/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ New lesson' })).not.toBeInTheDocument();
  });
});

describe('application shell', () => {
  it('renders the dashboard with grouped navigation and a breadcrumb', async () => {
    renderAt('/');
    await waitForPage();

    expect(screen.getByText('Your chess training today')).toBeInTheDocument();
    const groups = [...document.querySelectorAll('[data-nav-group]')].map(node => node.textContent);
    // Tests run in English (jsdom reports en-US and no locale is stored).
    // A guest has no staff section, so the "Manage" group is not rendered.
    expect(groups).toEqual(['Learn', 'AI Lab']);

    const nav = screen.getByRole('navigation', { name: 'Sections' });
    const visible = SECTIONS.filter(section => !section.adminOnly);
    expect(within(nav).getAllByRole('link')).toHaveLength(visible.length);
    expect(within(nav).getByRole('link', { current: 'page' })).toHaveTextContent('Dashboard');
    expect(screen.getByText(/Shatria \/ Learn \/ Dashboard/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#content');
  });

  it('follows real URLs: clicking a nav link renders that section', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await waitForPage();

    await user.click(screen.getByRole('link', { name: /Academy/ }));
    await waitForPage();

    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Academy');
    expect(screen.getByText(/Shatria \/ Learn \/ Academy/)).toBeInTheDocument();
    expect(screen.getByText('From zero to confident player')).toBeInTheDocument();
  });

  it('navigates from the global navbar search', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await waitForPage();

    const search = screen.getByRole('combobox', { name: 'Search sections' });
    await user.click(search);
    await user.type(search, 'network');

    const result = screen.getByRole('option', { name: /Neural Network/ });
    expect(result).toBeInTheDocument();
    await user.click(result);
    await waitForPage();

    expect(screen.getByText(/Shatria \/ AI Lab \/ Neural Network/)).toBeInTheDocument();
    expect(search).toHaveValue('');
  });

  it('collapses and expands a navigation group', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await waitForPage();

    const group = screen.getByRole('button', { name: 'Learn' });
    expect(group).toHaveAttribute('aria-expanded', 'true');

    await user.click(group);
    expect(group).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Academy' })).not.toBeInTheDocument();

    await user.click(group);
    expect(group).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Academy' })).toBeInTheDocument();
  });

  it('renders a not-found panel for unknown routes', () => {
    renderAt('/nope');
    expect(screen.getByText('Page not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/');
  });

  it('opens the mobile drawer and closes it with Escape', async () => {
    setViewport(390);
    const user = userEvent.setup();
    renderAt('/');
    await waitForPage();

    expect(screen.queryByRole('dialog', { name: 'Sections' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open navigation' }));
    expect(screen.getByRole('dialog', { name: 'Sections' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Sections' })).not.toBeInTheDocument();
    });

    setViewport(1280);
  });

  it('closes the drawer when a section is picked', async () => {
    setViewport(390);
    const user = userEvent.setup();
    renderAt('/');
    await waitForPage();

    await user.click(screen.getByRole('button', { name: 'Open navigation' }));
    const dialog = screen.getByRole('dialog', { name: 'Sections' });
    await user.click(within(dialog).getByRole('link', { name: /Tactics/ }));
    await waitForPage();

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Sections' })).not.toBeInTheDocument();
    });
    expect(screen.getByText(/Shatria \/ Learn \/ Tactics/)).toBeInTheDocument();

    setViewport(1280);
  });

  it('toggles and persists the theme', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await waitForPage();

    expect(document.documentElement.dataset.theme).toBe('dark');
    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('chess-ai-lab.theme')).toBe('light');

    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});

describe('key section interactions', () => {
  it('starts a tactics session on the real board', async () => {
    const user = userEvent.setup();
    renderAt('/tactics');
    await waitForPage();

    await user.click(screen.getByRole('button', { name: '🎯 Start training' }));

    expect(await screen.findByText('Your move')).toBeInTheDocument();
    expect(document.querySelectorAll('#content .square')).toHaveLength(64);
  });

  it('opens an academy lesson from the recommended button', async () => {
    const user = userEvent.setup();
    renderAt('/academy');
    await waitForPage();

    const continueButton = screen.getByRole('button', { name: /Continue|Review/ });
    await user.click(continueButton);

    expect(await screen.findByText(/Step 1 of/)).toBeInTheDocument();
  });

  it('renders the play board with 64 squares and the opponent picker', async () => {
    renderAt('/play');
    await waitForPage();

    expect(document.querySelectorAll('#content .square')).toHaveLength(64);
    expect(screen.getByText('Opponent')).toBeInTheDocument();
  });

  it('loads the analysis sample into the PGN form', async () => {
    const user = userEvent.setup();
    renderAt('/analysis');
    await waitForPage();

    await user.click(screen.getByRole('button', { name: 'Load sample' }));
    const field = screen.getByRole('textbox', { name: 'PGN' });
    expect(field.value).toContain('1.');
    expect(screen.getByRole('button', { name: /Analyse game/ })).toBeInTheDocument();
  });

  it('switches profile tabs to missions and settings', async () => {
    const user = userEvent.setup();
    renderAt('/profile');
    await waitForPage();

    await user.click(screen.getByRole('tab', { name: 'Daily missions' }));
    expect(await screen.findByText(/Missions reset at local midnight/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Settings & data' }));
    expect(await screen.findByText('XP target per day')).toBeInTheDocument();
  });

  it('renders the AI lessons catalogue', async () => {
    renderAt('/lessons');
    await waitForPage();
    expect(screen.getByText('Learn — 16 interactive lessons')).toBeInTheDocument();
  });
});

describe('every section renders', () => {
  const markers = {
    dashboard: 'Your chess training today',
    academy: 'From zero to confident player',
    tactics: 'Tactics trainer',
    chess: 'Play chess',
    analysis: 'Game analysis',
    shop: 'Shop & customization',
    profile: 'My profile',
    learn: 'Learn — 16 interactive lessons',
    'ai-lab': 'Welcome to the AI Laboratory',
    training: 'Training Center',
    network: /Run one forward pass/,
    statistics: 'Training statistics',
    experiments: 'Experiment Lab',
    arena: 'Face off agent kinds in real matches.',
    brain: 'AI vs Human Brain',
    friends: 'Sign in to have friends',
    online: 'Sign in to play online',
    admin: 'Content administration',
  };

  // Admin is staff-only: a guest is redirected, so it is covered by its own test.
  for (const section of SECTIONS.filter(section => !section.adminOnly)) {
    it(`renders ${section.id} without falling back to the error boundary`, async () => {
      const { unmount } = renderAt(section.path);
      await waitForPage();

      expect(document.body.textContent).not.toContain('Section failed to render');
      expect(screen.getByText(markers[section.id])).toBeInTheDocument();
      expect(document.getElementById('content')?.children.length).toBeGreaterThan(0);
      unmount();
    });
  }
});
