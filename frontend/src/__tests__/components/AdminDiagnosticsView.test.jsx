import { render, screen, within } from '@testing-library/react';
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

const BASE_STATS = {
  level: 2,
  xp: 30,
  required_xp: 225,
  total_xp: 180,
  xp_to_next_level: 195,
  progress_percent: 13,
  streak: 3,
  record_streak: 5,
  today_xp: 30,
  today_subtasks: 1,
  today_tasks: 0,
  total_tasks_to_do_today: 1,
  focus_sessions_today: 0,
};

describe('AdminDiagnosticsView & RBAC Sidebar Visibility (F-01)', () => {
  it('hides Painel de Testes from regular users and redirects /admin/diagnostico to Kanban', async () => {
    setStoredToken('jwt-regular-user');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const path = String(url);
      if (path.endsWith('/auth/me')) {
        return jsonResponse(200, {
          id: '11111111-1111-1111-1111-111111111111',
          name: 'Usuário Comum',
          email: 'comum@example.com',
          is_admin: false,
          total_xp: 180,
          level: 2,
          xp: 30,
          required_xp: 225,
          streak: 1,
          record_streak: 1,
        });
      }
      if (path.endsWith('/user/stats')) {
        return jsonResponse(200, BASE_STATS);
      }
      if (path.endsWith('/tasks')) {
        return jsonResponse(200, []);
      }
      if (path.endsWith('/user/settings')) {
        return jsonResponse(200, { pomodoro_minutes: 25 });
      }
      return jsonResponse(404, { detail: 'Not found' });
    });

    render(
      <MemoryRouter initialEntries={['/admin/diagnostico']}>
        <App />
      </MemoryRouter>
    );

    await screen.findByText('Sua mesa está limpa.');
    const sidebar = screen.getByLabelText('Menu lateral');
    expect(within(sidebar).queryByRole('link', { name: /Painel de Testes/i })).not.toBeInTheDocument();
  });

  it('displays Painel de Testes for Dante (is_admin=true) and runs Self-Check and Pytest suites', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-dante-admin');

    const recordedCalls = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const path = String(url);
      const method = init?.method || 'GET';
      recordedCalls.push({ method, path, body: init?.body ? JSON.parse(init.body) : null });

      if (path.endsWith('/auth/me')) {
        return jsonResponse(200, {
          id: '22222222-2222-2222-2222-222222222222',
          name: 'Dante Alsino',
          email: 'dante@example.com',
          is_admin: true,
          total_xp: 180,
          level: 2,
          xp: 30,
          required_xp: 225,
          streak: 3,
          record_streak: 5,
        });
      }
      if (path.endsWith('/user/stats')) {
        return jsonResponse(200, BASE_STATS);
      }
      if (path.endsWith('/tasks')) {
        return jsonResponse(200, []);
      }
      if (path.endsWith('/user/settings')) {
        return jsonResponse(200, { pomodoro_minutes: 25 });
      }
      if (path.endsWith('/admin/diagnostics/overview')) {
        return jsonResponse(200, {
          environment: 'development',
          python_version: '3.12.16',
          database_status: 'connected',
          database_latency_ms: 1.42,
          alembic_current_rev: '0003',
          alembic_head_rev: '0003',
          alembic_is_up_to_date: true,
          default_ai_provider: 'groq',
          default_ai_model: 'openai/gpt-oss-20b',
          pytest_available: true,
          counts: { users: 1, tasks: 4, subtasks: 12, badges_unlocked: 3 },
        });
      }
      if (path.endsWith('/admin/diagnostics/self-check') && method === 'POST') {
        return jsonResponse(200, {
          status: 'passed',
          executed_at: '2026-12-27T18:00:00Z',
          duration_ms: 48.5,
          total_checks: 6,
          passed_checks: 6,
          failed_checks: 0,
          skipped_checks: 0,
          checks: [
            {
              name: 'Conectividade SQL & Integridade de Tabelas',
              category: 'database',
              status: 'passed',
              duration_ms: 2.1,
              detail: 'Conexão ativa e todas as 6 tabelas de domínio verificadas.',
            },
            {
              name: 'Conectividade Externa com Provedor de IA',
              category: 'ai_provider',
              status: 'passed',
              duration_ms: 41.2,
              detail: "Provedor 'groq' (openai/gpt-oss-20b) respondeu em 41 ms.",
            },
          ],
        });
      }
      if (path.endsWith('/admin/diagnostics/run-tests') && method === 'POST') {
        const body = JSON.parse(init.body);
        return jsonResponse(200, {
          scope: body.scope,
          status: 'passed',
          executed_at: '2026-12-27T18:01:00Z',
          duration_seconds: 3.14,
          total: 67,
          passed: 67,
          failed: 0,
          errors: 0,
          skipped: 0,
          tests: [
            {
              nodeid: 'tests.unit.test_security::test_jwt_create_and_decode_roundtrip',
              status: 'passed',
              duration_ms: 12.4,
              message: null,
            },
          ],
          output_tail: '67 passed in 3.14s',
        });
      }
      return jsonResponse(404, { detail: 'Not found' });
    });

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>
    );

    await screen.findByText('Sua mesa está limpa.');

    const sidebar = screen.getByLabelText('Menu lateral');
    const adminLink = within(sidebar).getByRole('link', { name: /Painel de Testes/i });
    expect(adminLink).toBeInTheDocument();

    await user.click(adminLink);

    expect(await screen.findByText('Painel de Diagnóstico & Testes')).toBeInTheDocument();
    expect(await screen.findByText('Schema 100% em dia')).toBeInTheDocument();
    expect(screen.getByTestId('diag-card-db')).toHaveTextContent('Conectado');

    // Executa Autodiagnóstico Rápido com ping da IA marcado
    await user.click(screen.getByLabelText('Testar conexão ao vivo com a IA'));
    await user.click(screen.getByRole('button', { name: /Rodar Autodiagnóstico Rápido/i }));

    const selfResults = await screen.findByTestId('self-check-results');
    expect(selfResults).toHaveTextContent('6 aprovadas');
    expect(selfResults).toHaveTextContent("Provedor 'groq' (openai/gpt-oss-20b) respondeu em 41 ms.");

    // Seleciona escopo e executa suíte Pytest
    await user.selectOptions(screen.getByLabelText('Escopo da suíte Pytest'), 'all');
    await user.click(screen.getByRole('button', { name: /Executar Suíte Pytest/i }));

    const pytestResults = await screen.findByTestId('pytest-results');
    expect(pytestResults).toHaveTextContent('67 passaram');
    expect(pytestResults).toHaveTextContent('test_jwt_create_and_decode_roundtrip');

    // Abre log do terminal
    await user.click(screen.getByRole('button', { name: 'Ver Log do Terminal' }));
    expect(screen.getByText('67 passed in 3.14s')).toBeInTheDocument();
  });

  it('opens AdminUsersModal to inspect provider, reset password, and delete another account', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-dante-users-admin');

    let usersList = [
      {
        id: '22222222-2222-2222-2222-222222222222',
        name: 'Dante Alsino',
        email: 'dante@example.com',
        is_admin: true,
        level: 2,
        total_xp: 180,
        tasks_count: 2,
        ai_provider: 'groq',
        ai_model: 'openai/gpt-oss-20b',
        has_custom_api_key: false,
        created_at: '2026-12-20T12:00:00Z',
      },
      {
        id: '33333333-3333-3333-3333-333333333333',
        name: 'Maria Teste',
        email: 'maria@example.com',
        is_admin: false,
        level: 1,
        total_xp: 20,
        tasks_count: 1,
        ai_provider: 'gemini',
        ai_model: 'gemini-2.5-flash',
        has_custom_api_key: true,
        created_at: '2026-12-25T15:00:00Z',
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const path = String(url);
      const method = init?.method || 'GET';

      if (path.endsWith('/auth/me')) {
        return jsonResponse(200, {
          id: '22222222-2222-2222-2222-222222222222',
          name: 'Dante Alsino',
          email: 'dante@example.com',
          is_admin: true,
          total_xp: 180,
          level: 2,
          xp: 30,
          required_xp: 225,
          streak: 3,
          record_streak: 5,
        });
      }
      if (path.endsWith('/user/stats')) {
        return jsonResponse(200, BASE_STATS);
      }
      if (path.endsWith('/tasks')) {
        return jsonResponse(200, []);
      }
      if (path.endsWith('/user/settings')) {
        return jsonResponse(200, { pomodoro_minutes: 25 });
      }
      if (path.endsWith('/admin/diagnostics/overview')) {
        return jsonResponse(200, {
          environment: 'development',
          python_version: '3.12.16',
          database_status: 'connected',
          database_latency_ms: 1.1,
          alembic_current_rev: '0004',
          alembic_head_rev: '0004',
          alembic_is_up_to_date: true,
          default_ai_provider: 'groq',
          default_ai_model: 'openai/gpt-oss-20b',
          pytest_available: true,
          counts: { users: usersList.length, tasks: 3, subtasks: 6, badges_unlocked: 1 },
        });
      }
      if (path.endsWith('/admin/users') && method === 'GET') {
        return jsonResponse(200, usersList);
      }
      if (path.endsWith('/admin/users/33333333-3333-3333-3333-333333333333/reset-password') && method === 'POST') {
        return jsonResponse(200, {
          user_id: '33333333-3333-3333-3333-333333333333',
          email: 'maria@example.com',
          detail: "Senha da conta 'maria@example.com' redefinida com sucesso.",
        });
      }
      if (path.endsWith('/admin/users/33333333-3333-3333-3333-333333333333') && method === 'DELETE') {
        usersList = usersList.filter((u) => u.id !== '33333333-3333-3333-3333-333333333333');
        return jsonResponse(200, {
          deleted_user_id: '33333333-3333-3333-3333-333333333333',
          deleted_email: 'maria@example.com',
        });
      }
      return jsonResponse(404, { detail: 'Not found' });
    });

    render(
      <MemoryRouter initialEntries={['/admin/diagnostico']}>
        <App />
      </MemoryRouter>
    );

    await screen.findByText('Painel de Diagnóstico & Testes');
    await user.click(screen.getByRole('button', { name: /Gerenciar Contas/i }));

    const dialog = await screen.findByRole('dialog');
    const mariaRow = await within(dialog).findByTestId('admin-user-row-maria@example.com');
    expect(mariaRow).toHaveTextContent('Maria Teste');
    expect(mariaRow).toHaveTextContent('Google Gemini (gemini-2.5-flash)');
    expect(mariaRow).toHaveTextContent('Chave própria (BYOK)');

    const danteRow = within(dialog).getByTestId('admin-user-row-dante@example.com');
    expect(within(danteRow).getByRole('button', { name: /Apagar/i })).toBeDisabled();

    // Resetar senha da Maria
    await user.click(within(mariaRow).getByRole('button', { name: /Resetar Senha/i }));
    await user.type(
      within(mariaRow).getByLabelText('Nova senha para maria@example.com'),
      'NovaSenhaSegura99!'
    );
    await user.click(within(mariaRow).getByRole('button', { name: 'Salvar Nova Senha' }));
    expect(
      await screen.findByText("Senha da conta 'maria@example.com' redefinida com sucesso.")
    ).toBeInTheDocument();

    // Apagar conta da Maria com confirmação em 2 etapas
    await user.click(within(mariaRow).getByRole('button', { name: /Apagar/i }));
    await user.click(within(mariaRow).getByRole('button', { name: 'Confirmar Exclusão' }));

    expect(await screen.findByText('Conta "maria@example.com" apagada com sucesso.')).toBeInTheDocument();
    expect(within(dialog).queryByTestId('admin-user-row-maria@example.com')).not.toBeInTheDocument();
  });
});
