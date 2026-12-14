import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { setStoredToken } from '../../services/api';

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const MOCK_USER = {
  id: '22222222-2222-2222-2222-222222222222',
  name: 'Grace Hopper',
  email: 'grace@example.com',
  total_xp: 80,
  level: 1,
  xp: 80,
  required_xp: 150,
  streak: 2,
  record_streak: 4,
};

const MOCK_STATS = {
  level: 1,
  xp: 80,
  required_xp: 150,
  total_xp: 80,
  xp_to_next_level: 70,
  progress_percent: 53,
  streak: 2,
  record_streak: 4,
  today_xp: 40,
  today_subtasks: 2,
  today_tasks: 1,
  total_tasks_to_do_today: 2,
  focus_sessions_today: 0,
};

describe('Layout responsive drawer, Dark/Light theme, and Tasktion branding', () => {
  it('toggles Dark/Light mode on <html> and localStorage, opens/closes mobile Sidebar drawer, and has zero Aura Tasks text', async () => {
    const user = userEvent.setup();
    setStoredToken('valid-jwt-session');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const path = String(url);
      if (path.endsWith('/auth/me')) {
        return jsonResponse(200, MOCK_USER);
      }
      if (path.endsWith('/user/stats')) {
        return jsonResponse(200, MOCK_STATS);
      }
      if (path.includes('/tasks')) {
        return jsonResponse(200, []);
      }
      return jsonResponse(404, { detail: 'Not found' });
    });

    const { container } = render(
      <MemoryRouter>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Sua mesa está limpa.')).toBeInTheDocument();
    });

    // 1. Branding Tasktion unificado: zero "Aura Tasks" e zero URL externa googleusercontent
    expect(screen.getByText('Tasktion')).toBeInTheDocument();
    expect(container.textContent).not.toContain('Aura Tasks');
    expect(container.innerHTML).not.toContain('googleusercontent.com');
    const logos = screen.getAllByAltText('Tasktion Logo');
    expect(logos.length).toBeGreaterThan(0);
    expect(logos[0].getAttribute('src')).toBe('/logo.svg');

    // 2. Alternância de Tema (Dark -> Light -> Dark)
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    const themeBtn = screen.getByRole('button', { name: 'Alternar tema' });

    await user.click(themeBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('theme')).toBe('light');

    await user.click(themeBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('theme')).toBe('dark');

    // 3. Menu Hambúrguer abre e fecha o Drawer Mobile da Sidebar
    const sidebar = screen.getByLabelText('Menu lateral');
    expect(sidebar.getAttribute('data-open')).toBe('false');
    expect(screen.queryByTestId('sidebar-backdrop')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Abrir menu' }));
    expect(sidebar.getAttribute('data-open')).toBe('true');
    expect(screen.getByTestId('sidebar-backdrop')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Fechar menu' }));
    expect(sidebar.getAttribute('data-open')).toBe('false');
    expect(screen.queryByTestId('sidebar-backdrop')).not.toBeInTheDocument();
  });
});
