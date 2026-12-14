import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { getStoredToken } from '../../services/api';

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const MOCK_USER = {
  id: '11111111-1111-1111-1111-111111111111',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  total_xp: 0,
  level: 1,
  xp: 0,
  required_xp: 150,
  streak: 0,
  record_streak: 0,
};

const MOCK_STATS = {
  level: 1,
  xp: 0,
  required_xp: 150,
  total_xp: 0,
  xp_to_next_level: 150,
  progress_percent: 0,
  streak: 0,
  record_streak: 0,
  today_xp: 0,
  today_subtasks: 0,
  today_tasks: 0,
  total_tasks_to_do_today: 0,
  focus_sessions_today: 0,
};

describe('AuthView registration, login, and logout flows', () => {
  it('registers a new account, stores JWT session, renders workspace, and logs out cleanly', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const path = String(url);
      if (path.endsWith('/auth/register')) {
        return jsonResponse(201, {
          access_token: 'jwt-new-user-token',
          token_type: 'bearer',
          user: MOCK_USER,
        });
      }
      if (path.endsWith('/user/stats')) {
        return jsonResponse(200, MOCK_STATS);
      }
      if (path.includes('/tasks')) {
        return jsonResponse(200, []);
      }
      return jsonResponse(404, { detail: 'Not found' });
    });

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByText('Acesse seu workspace')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Criar Conta' }));
    await user.type(screen.getByLabelText('Nome'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('E-mail'), 'ada@example.com');
    await user.type(screen.getByLabelText('Senha'), 'SenhaForte123!');
    await user.click(screen.getByRole('button', { name: /Cadastrar e Entrar/i }));

    await waitFor(() => {
      expect(screen.getByText('Sua mesa está limpa.')).toBeInTheDocument();
    });
    expect(getStoredToken()).toBe('jwt-new-user-token');
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();

    // Clicar em Sair limpa a sessão e retorna ao login
    await user.click(screen.getByRole('button', { name: 'Sair' }));

    await waitFor(() => {
      expect(screen.getByText('Acesse seu workspace')).toBeInTheDocument();
    });
    expect(getStoredToken()).toBeNull();
  });

  it('displays backend error message when login fails with 401', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(401, { detail: 'E-mail ou senha inválidos.' })
    );

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText('E-mail'), 'ada@example.com');
    await user.type(screen.getByLabelText('Senha'), 'Errada123');
    await user.click(screen.getByRole('button', { name: /Entrar no Workspace/i }));

    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((el) => el.textContent.includes('E-mail ou senha inválidos.'))).toBe(true);
    expect(getStoredToken()).toBeNull();
  });
});
