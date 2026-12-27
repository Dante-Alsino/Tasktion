import { render, screen, waitFor, within } from '@testing-library/react';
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
  id: '33333333-3333-3333-3333-333333333333',
  name: 'Alan Turing',
  email: 'alan@example.com',
  total_xp: 40,
  level: 1,
  xp: 40,
  required_xp: 150,
  streak: 1,
  record_streak: 2,
};

const MOCK_STATS = {
  level: 1,
  xp: 40,
  required_xp: 150,
  total_xp: 40,
  xp_to_next_level: 110,
  progress_percent: 27,
  streak: 1,
  record_streak: 2,
  today_xp: 40,
  today_subtasks: 1,
  today_tasks: 0,
  total_tasks_to_do_today: 2,
  focus_sessions_today: 0,
};

function makeTasksFixture() {
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  return [
    {
      id: 'task-uuid-1',
      display_code: 'TSK-001',
      title: 'Refatorar API FastAPI',
      description: 'Modularizar routers',
      difficulty: 'Demorado',
      status: 'A Fazer',
      position: 0,
      due_date: yesterday,
      tags: ['backend'],
      total_xp: 50,
      earned_xp: 0,
      subtasks: [
        {
          id: 'sub-uuid-1',
          task_id: 'task-uuid-1',
          text: 'Separar camada de serviços',
          xp_reward: 20,
          estimated_minutes: 5,
          is_quick_win: true,
          completed: false,
          position: 0,
        },
        {
          id: 'sub-uuid-2',
          task_id: 'task-uuid-1',
          text: 'Adicionar cobertura Pytest',
          xp_reward: 30,
          estimated_minutes: 20,
          is_quick_win: false,
          completed: false,
          position: 1,
        },
      ],
    },
    {
      id: 'task-uuid-2',
      display_code: 'TSK-002',
      title: 'Estudar Tailwind CSS',
      description: 'Tokens de tema Dark e Light',
      difficulty: 'Fácil',
      status: 'A Fazer',
      position: 1,
      due_date: nextWeek,
      tags: ['frontend'],
      total_xp: 20,
      earned_xp: 0,
      subtasks: [
        {
          id: 'sub-uuid-3',
          task_id: 'task-uuid-2',
          text: 'Configurar variáveis RGB',
          xp_reward: 20,
          estimated_minutes: 10,
          is_quick_win: false,
          completed: false,
          position: 0,
        },
      ],
    },
  ];
}

describe('Kanban Optimistic UI with rollback, 503 ManualTaskModal fallback, Filters, and Undo Delete', () => {
  it('marks subtask optimistically BEFORE API resolves and rolls back with error Toast on HTTP 500', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-optimistic-session');

    let resolvePatch;
    const deferredPatchPromise = new Promise((resolve) => {
      resolvePatch = resolve;
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const path = String(url);
      if (path.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse(200, MOCK_USER));
      }
      if (path.endsWith('/user/stats')) {
        return Promise.resolve(jsonResponse(200, MOCK_STATS));
      }
      if (path.endsWith('/tasks') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(jsonResponse(200, makeTasksFixture()));
      }
      if (path.includes('/subtasks/sub-uuid-1') && init?.method === 'PATCH') {
        return deferredPatchPromise;
      }
      return Promise.resolve(jsonResponse(404, { detail: 'Not found' }));
    });

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>
    );

    const checkbox = await screen.findByRole('checkbox', {
      name: 'Concluir passo: Separar camada de serviços',
    });
    expect(checkbox).toHaveAttribute('aria-checked', 'false');

    // Clica na subtarefa: UI marca imediatamente ANTES do servidor responder
    await user.click(checkbox);

    const optimisticCheckbox = screen.getByRole('checkbox', {
      name: 'Concluir passo: Separar camada de serviços',
    });
    expect(optimisticCheckbox).toHaveAttribute('aria-checked', 'true');

    // Card foi movido otimisticamente para a coluna "Em Andamento"
    const inProgressCol = screen.getByTestId('kanban-column-Em Andamento');
    expect(within(inProgressCol).getByText('Refatorar API FastAPI')).toBeInTheDocument();

    // Agora a API responde com erro 500 -> deve fazer rollback completo + exibir Toast de erro
    resolvePatch(jsonResponse(500, { detail: 'Falha transacional no banco.' }));

    await waitFor(() => {
      const revertedCheckbox = screen.getByRole('checkbox', {
        name: 'Concluir passo: Separar camada de serviços',
      });
      expect(revertedCheckbox).toHaveAttribute('aria-checked', 'false');
    });

    const todoCol = screen.getByTestId('kanban-column-A Fazer');
    expect(within(todoCol).getByText('Refatorar API FastAPI')).toBeInTheDocument();
    expect(await screen.findByText('Falha transacional no banco.')).toBeInTheDocument();
  });

  it('auto-opens ManualTaskModal pre-filled with typed objective when AI returns 503 AI_UNAVAILABLE', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-fallback-session');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const path = String(url);
      if (path.endsWith('/auth/me')) {
        return jsonResponse(200, MOCK_USER);
      }
      if (path.endsWith('/user/stats')) {
        return jsonResponse(200, MOCK_STATS);
      }
      if (path.endsWith('/tasks') && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, []);
      }
      if (path.endsWith('/ai/breakdown') && init?.method === 'POST') {
        return jsonResponse(503, {
          code: 'AI_UNAVAILABLE',
          detail: 'Nenhuma chave de API configurada para o provedor selecionado.',
        });
      }
      if (path.endsWith('/tasks') && init?.method === 'POST') {
        const body = JSON.parse(init.body);
        return jsonResponse(201, {
          id: 'manual-created-1',
          display_code: 'TSK-001',
          title: body.title,
          description: body.description,
          difficulty: body.difficulty,
          status: 'A Fazer',
          position: 0,
          due_date: body.due_date,
          tags: body.tags || [],
          total_xp: 0,
          earned_xp: 0,
          subtasks: [],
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

    const headerInput = screen.getByPlaceholderText('Qual o seu próximo grande objetivo?');
    await user.type(headerInput, 'Dominar Kubernetes na prática');
    await user.click(screen.getByRole('button', { name: /Desmembrar com IA/i }));

    // Modal manual deve abrir automaticamente com o título já preenchido
    const dialog = await screen.findByRole('dialog');
    const titleField = within(dialog).getByLabelText('Título da Tarefa');
    expect(titleField).toHaveValue('Dominar Kubernetes na prática');

    // Usuário salva a tarefa pelo modal de fallback
    await user.click(within(dialog).getByRole('button', { name: 'Criar Tarefa' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Dominar Kubernetes na prática')).toBeInTheDocument();
  });

  it('filters cards by search, difficulty, tag, and overdue, and restores deleted task via Toast Desfazer', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-filters-session');

    const deleteCalls = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const path = String(url);
      if (path.endsWith('/auth/me')) {
        return jsonResponse(200, MOCK_USER);
      }
      if (path.endsWith('/user/stats')) {
        return jsonResponse(200, MOCK_STATS);
      }
      if (path.endsWith('/tasks')) {
        return jsonResponse(200, makeTasksFixture());
      }
      if (init?.method === 'DELETE') {
        deleteCalls.push(path);
        return jsonResponse(200, { deleted_task_id: 'task-uuid-1' });
      }
      return jsonResponse(404, { detail: 'Not found' });
    });

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>
    );

    await screen.findByText('Refatorar API FastAPI');
    expect(screen.getByText('Estudar Tailwind CSS')).toBeInTheDocument();

    // 1. Filtro textual
    const searchInput = screen.getByLabelText('Filtrar tarefas');
    await user.type(searchInput, 'Tailwind');
    expect(screen.queryByText('Refatorar API FastAPI')).not.toBeInTheDocument();
    expect(screen.getByText('Estudar Tailwind CSS')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    // 2. Filtro por dificuldade
    await user.selectOptions(screen.getByLabelText('Filtrar por dificuldade'), 'Demorado');
    expect(screen.getByText('Refatorar API FastAPI')).toBeInTheDocument();
    expect(screen.queryByText('Estudar Tailwind CSS')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    // 3. Filtro por tag
    await user.selectOptions(screen.getByLabelText('Filtrar por tag'), 'frontend');
    expect(screen.queryByText('Refatorar API FastAPI')).not.toBeInTheDocument();
    expect(screen.getByText('Estudar Tailwind CSS')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    // 4. Filtro por atraso (overdue)
    await user.selectOptions(screen.getByLabelText('Filtrar por prazo'), 'overdue');
    expect(screen.getByText('Refatorar API FastAPI')).toBeInTheDocument();
    expect(screen.queryByText('Estudar Tailwind CSS')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    // 5. Exclusão com Toast "Desfazer" decrementa totalTasksToDoToday (0 de 2 -> 0 de 1) e restaura (0 de 2) sem DELETE
    expect(screen.getByText('0 de 2 tarefas')).toBeInTheDocument();
    const card1 = screen.getByTestId('task-card-TSK-001');
    await user.click(within(card1).getByRole('button', { name: 'Excluir Tarefa' }));

    expect(screen.queryByText('Refatorar API FastAPI')).not.toBeInTheDocument();
    expect(screen.getByText('0 de 1 tarefas')).toBeInTheDocument();
    const undoBtn = await screen.findByRole('button', { name: 'Desfazer' });
    await user.click(undoBtn);

    expect(await screen.findByText('Refatorar API FastAPI')).toBeInTheDocument();
    expect(screen.getByText('0 de 2 tarefas')).toBeInTheDocument();
    expect(deleteCalls).toHaveLength(0);
  });
});
