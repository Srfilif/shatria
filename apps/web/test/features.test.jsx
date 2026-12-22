/**
 * features.test.jsx — Deep interaction tests for the riskiest flows.
 *
 * Bot scheduling, real PGN analysis, tactics recording with the confirm
 * dialog, the PGN prompt, training controls, a real arena match and admin
 * validation. Each file run gets a fresh lab singleton (worker isolation).
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../src/app/App.jsx';
import { FeedbackProvider } from '../src/app/providers/FeedbackProvider.jsx';
import { LabProvider } from '../src/app/providers/LabProvider.jsx';
import AdminPage from '../src/features/admin/AdminPage.jsx';
import { LocaleProvider } from '../src/shared/i18n/LocaleContext.jsx';
import { SAMPLE_PGN } from '../src/analysis/samples.js';

function renderAt(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

async function waitForPage() {
  const { waitForElementToBeRemoved } = await import('@testing-library/react');
  const loading = screen.queryByText('Loading section…');
  if (loading) await waitForElementToBeRemoved(loading, { timeout: 15000 });
}

describe('analysis runs the real engine', () => {
  it('analyses the sample game at depth 2 and shows the report', async () => {
    const user = userEvent.setup();
    renderAt('/analysis');
    await waitForPage();

    await user.click(screen.getByRole('button', { name: 'Load sample' }));
    await user.click(screen.getByRole('button', { name: /Analyse game/ }));

    expect(await screen.findByText('Analysis report', {}, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.getByText('Move table')).toBeInTheDocument();
    expect(screen.getByText('Critical moments')).toBeInTheDocument();
    expect(screen.getByText('Recommendations')).toBeInTheDocument();
  }, 20000);
});

describe('tactics records attempts through the confirm dialog', () => {
  it('resigns a puzzle and lands on the failed report', async () => {
    const user = userEvent.setup();
    renderAt('/tactics');
    await waitForPage();

    await user.click(screen.getByRole('button', { name: '🎯 Start training' }));
    expect(await screen.findByText('Your move')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Resign puzzle' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Record fail' }));

    expect(await screen.findByText('Puzzle recorded as failed')).toBeInTheDocument();
    expect(screen.getByText('Why this works')).toBeInTheDocument();
  }, 15000);
});

describe('play prompt and bot scheduling', () => {
  it('opens the PGN prompt and cancels without side effects', async () => {
    const user = userEvent.setup();
    renderAt('/play');
    await waitForPage();

    await user.click(screen.getByRole('button', { name: '📂 Load PGN' }));
    expect(await screen.findByRole('dialog', { name: 'Load a PGN' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Load a PGN' })).not.toBeInTheDocument();
    });
    expect(screen.getByText('No moves yet.')).toBeInTheDocument();
  });

  it('loads a PGN through the prompt and shows its history', async () => {
    const user = userEvent.setup();
    renderAt('/play');
    await waitForPage();

    await user.click(screen.getByRole('button', { name: '📂 Load PGN' }));
    const dialog = await screen.findByRole('dialog', { name: 'Load a PGN' });
    const field = dialog.querySelector('textarea');
    fireEvent.change(field, { target: { value: SAMPLE_PGN } });
    await user.click(screen.getByRole('button', { name: 'Load PGN' }));

    await waitFor(() => {
      expect(screen.queryByText('No moves yet.')).not.toBeInTheDocument();
    });
  });

  it('lets the bot move automatically when the player is Black in PvB', async () => {
    const user = userEvent.setup();
    renderAt('/play');
    await waitForPage();

    await user.click(screen.getByRole('button', { name: /Player vs Player/ }));
    await user.click(await screen.findByRole('option', { name: 'Player vs Bot' }));

    await user.click(screen.getByRole('button', { name: /White/ }));
    await user.click(await screen.findByRole('option', { name: 'Black' }));

    expect(await screen.findByText('Black to move', {}, { timeout: 12000 })).toBeInTheDocument();
  }, 20000);
});

describe('training controls drive the real trainer', () => {
  it('starts and stops training with coherent button states', async () => {
    const user = userEvent.setup();
    renderAt('/training');
    await waitForPage();

    const start = screen.getByRole('button', { name: '▶ Start training' });
    const pause = screen.getByRole('button', { name: '⏸ Pause' });
    const stop = screen.getByRole('button', { name: '⏹ Stop' });

    await user.click(start);
    expect(start).toBeDisabled();
    expect(pause).toBeEnabled();

    await user.click(stop);
    expect(stop).toBeDisabled();
    expect(start).toBeEnabled();
  }, 15000);
});

describe('arena plays a real match', () => {
  it('runs one random-vs-random game and records it', async () => {
    const user = userEvent.setup();
    renderAt('/arena');
    await waitForPage();

    const games = screen.getByRole('textbox', { name: 'Games to play' });
    await user.clear(games);
    await user.type(games, '1');

    await user.click(screen.getByRole('button', { name: '▶ Run matches' }));
    expect(await screen.findByText(/1 match queued completed/, {}, { timeout: 20000 })).toBeInTheDocument();
    expect(screen.getByText('Random vs Heuristic')).toBeInTheDocument();
  }, 25000);
});

describe('admin validates before saving', () => {
  it('shows validation errors when saving an empty lesson', async () => {
    // The /admin route is gated behind the admin role, so render the page
    // itself inside its providers instead of signing in as staff.
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <LocaleProvider>
          <FeedbackProvider>
            <LabProvider>
              <AdminPage />
            </LabProvider>
          </FeedbackProvider>
        </LocaleProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('tab', { name: 'Content' }));
    await user.click(screen.getByRole('button', { name: '+ New lesson' }));
    expect(await screen.findByText('Lesson details')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Validation errors')).toBeInTheDocument();
  });
});
