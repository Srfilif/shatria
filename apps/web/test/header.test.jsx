/**
 * header.test.jsx — Navbar account menu.
 *
 * The application suite runs as a guest (there is no API server in jsdom), so
 * this file mocks the session port to exercise the signed-in dropdown.
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '../src/shared/i18n/LocaleContext.jsx';
import ProfileMenu from '../src/app/layout/header/ProfileMenu.jsx';

const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }));

vi.mock('../src/app/providers/AuthProvider.jsx', () => ({
  useAuth: () => ({
    status: 'authed',
    user: {
      displayName: 'Ada Lovelace',
      email: 'ada@example.com',
      avatar: '♛',
    },
    account: { coins: 120 },
    signOut,
  }),
}));

function renderMenu() {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <ProfileMenu />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

describe('profile menu', () => {
  beforeEach(() => {
    signOut.mockClear();
  });

  it('shows identity and wallet in the dropdown', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Open account menu' }));

    expect(await screen.findByRole('menu')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getAllByText('Ada Lovelace').length).toBeGreaterThan(0);
    expect(screen.getByRole('menuitem', { name: /Shop/ })).toHaveTextContent('120');
  });

  it('signs out from the account menu', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Open account menu' }));
    await user.click(await screen.findByRole('menuitem', { name: /Sign out/ }));

    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
