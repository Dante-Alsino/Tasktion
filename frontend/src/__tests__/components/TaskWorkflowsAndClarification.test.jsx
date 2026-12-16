import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import App from '../../App';
import {
  adaptUserStats,
  classifyDueDate,
  deriveParentStatus,
} from '../../hooks/useTasks';
import { setStoredToken } from '../../services/api';

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const MOCK_USER = {
  id: '44444444-4444-4444-4444-444444444444',
  name: 'Grace Hopper',
  email: 'grace@example.com',
  total_xp: 120,
  level: 1,
  xp: 120,
  required_xp: 150,
  streak: 2,
  record_streak: 4,
};

const MOCK_STATS = {
  level: 1,
  xp: 120,
  required_xp: 150,
  total_xp: 120,
  xp_to_next_level: 30,
  progress_percent: 80,
  streak: 2,
  record_streak: 4,
  today_xp: 30,
  today_subtasks: 1,
  today_tasks: 0,
  total_tasks_to_do_today: 1,
  focus_sessions_today: 0,
};

function makeInitialTasks() {
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 0, 0);

  return [
    {
      id: 'task-wf-1',
      display_code: 'TSK-001',
      title: 'Planejar arquitetura do sistema',
      description: 'Desenhar módulos e contratos',
      difficulty: 'Médio',
      status: 'A Fazer',
      position: 0,
      due_date: todayEnd.toISOString(),
      tags: ['arquitetura'],
      total_xp: 45,
      earned_xp: 0,
      subtasks: [
        {
          id: 'sub-wf-1',
          task_id: 'task-wf-1',
          text: 'Escrever diagrama de componentes',
          xp_reward: 35,
          estimated_minutes: 5,
          is_quick_win: true,
          completed: false,
          position: 0,
        },
        {
          id: 'sub-wf-2',
          task_id: 'task-wf-1',
          text: 'Revisar contratos REST',
          xp_reward: 10,
          estimated_minutes: 15,
          is_quick_win: false,
          completed: false,
          position: 1,
        },
      ],
    },
  ];
}

describe('useTasks pure helpers', () => {
  it('adapts user stats, derives parent task statuses, and classifies due dates accurately', () => {
    expect(adaptUserStats(null)).toMatchObject({ level: 1, xp: 0, requiredXp: 150 });
    expect(adaptUserStats(MOCK_STATS)).toMatchObject({
      level: 1,
      xp: 120,
      requiredXp: 150,
      record: 4,
    });

    expect(deriveParentStatus([], 'Concluído')).toBe('A Fazer');
    expect(deriveParentStatus([], 'Em Andamento')).toBe('Em Andamento');
    expect(deriveParentStatus([{ completed: true }], 'A Fazer')).toBe('Concluído');
    expect(deriveParentStatus([{ completed: true }, { completed: false }], 'A Fazer')).toBe(
      'Em Andamento'
    );
    expect(deriveParentStatus([{ completed: false }], 'Em Andamento')).toBe('A Fazer');

    const now = new Date('2026-06-15T12:00:00Z');
    expect(classifyDueDate(null, 'A Fazer', now)).toBe('normal');
    expect(classifyDueDate('invalid-date', 'A Fazer', now)).toBe('normal');
    expect(classifyDueDate('2026-06-10T10:00:00Z', 'Concluído', now)).toBe('normal');
    expect(classifyDueDate('2026-06-10T10:00:00Z', 'A Fazer', now)).toBe('overdue');
    expect(classifyDueDate('2026-06-15T22:00:00Z', 'A Fazer', now)).toBe('due_today');
    expect(classifyDueDate('2026-06-20T22:00:00Z', 'A Fazer', now)).toBe('upcoming');
  });
});

describe('AI Clarification, Task CRUD, Inline Subtasks, Restructure, and Focus Launch', () => {
  it('runs AI clarification loop via AIFeedbackCard, creates task, and supports cancel', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-clarify-session');

    let aiCallCount = 0;
    const receivedAiBodies = [];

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
        aiCallCount += 1;
        const body = JSON.parse(init.body);
        receivedAiBodies.push(body);
        if (aiCallCount <= 2 && !body.clarification_context) {
          return jsonResponse(200, {
            status: 'clarification_needed',
            questions: ['Qual tema você quer priorizar?', 'Quanto tempo disponível por dia?'],
          });
        }
        return jsonResponse(200, {
          status: 'success',
          task: {
            id: 'task-ai-1',
            display_code: 'TSK-001',
            title: 'Plano de Estudos Python Async',
            description: 'Estudo prático orientado a projetos',
            difficulty: 'Médio',
            status: 'A Fazer',
            position: 0,
            due_date: null,
            tags: ['estudos'],
            total_xp: 40,
            earned_xp: 0,
            subtasks: [
              {
                id: 'sub-ai-1',
                task_id: 'task-ai-1',
                text: 'Ler introdução de asyncio por 5 min',
                xp_reward: 20,
                estimated_minutes: 5,
                is_quick_win: true,
                completed: false,
                position: 0,
              },
            ],
          },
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

    // 1. Dispara clarificação e testa cancelar no botão X
    const headerInput = screen.getByPlaceholderText('Qual o seu próximo grande objetivo?');
    await user.type(headerInput, 'Estudar');
    await user.click(screen.getByRole('button', { name: /Desmembrar com IA/i }));

    expect(await screen.findByText('Refinamento de Contexto IA')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar clarificação' }));
    expect(screen.queryByText('Refinamento de Contexto IA')).not.toBeInTheDocument();

    // 2. Dispara novamente e responde às perguntas
    await user.type(headerInput, 'Estudar Python');
    await user.click(screen.getByRole('button', { name: /Desmembrar com IA/i }));

    expect(await screen.findByText('Refinamento de Contexto IA')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Qual tema você quer priorizar?'), 'Asyncio e FastAPI');
    await user.type(screen.getByLabelText('Quanto tempo disponível por dia?'), '45 minutos');
    await user.click(screen.getByRole('button', { name: /Confirmar Respostas/i }));

    expect(await screen.findByText('Plano de Estudos Python Async')).toBeInTheDocument();
    expect(await screen.findByText('Plano estruturado com sucesso pela IA!')).toBeInTheDocument();
    expect(receivedAiBodies.at(-1)).toMatchObject({
      task_text: 'Estudar Python',
      clarification_questions: [
        'Qual tema você quer priorizar?',
        'Quanto tempo disponível por dia?',
      ],
      clarification_context: ['Asyncio e FastAPI', '45 minutos'],
    });
  });

  it('edits task via ManualTaskModal, adds/edits/deletes subtasks, restructures with AI, triggers Level Up, and flushes pending delete on pagehide', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-crud-session');

    const tasks = makeInitialTasks();
    const fetchCalls = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const path = String(url);
      fetchCalls.push({ path, method: init?.method || 'GET', body: init?.body });

      if (path.endsWith('/auth/me')) {
        return jsonResponse(200, MOCK_USER);
      }
      if (path.endsWith('/user/stats')) {
        return jsonResponse(200, MOCK_STATS);
      }
      if (path.endsWith('/tasks') && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, tasks);
      }
      if (path.endsWith('/tasks/task-wf-1') && init?.method === 'PATCH') {
        const body = JSON.parse(init.body);
        return jsonResponse(200, {
          ...tasks[0],
          ...body,
        });
      }
      if (path.endsWith('/tasks/task-wf-1/subtasks') && init?.method === 'POST') {
        const body = JSON.parse(init.body);
        return jsonResponse(201, {
          id: 'sub-wf-3',
          task_id: 'task-wf-1',
          text: body.text,
          xp_reward: 15,
          estimated_minutes: body.estimated_minutes ?? null,
          is_quick_win: false,
          completed: false,
          position: 2,
          parent_task_status: 'A Fazer',
        });
      }
      if (path.includes('/subtasks/sub-wf-2') && init?.method === 'PATCH') {
        const body = JSON.parse(init.body);
        return jsonResponse(200, {
          subtask: {
            ...tasks[0].subtasks[1],
            ...body,
          },
          parent_task_status: 'A Fazer',
          user_stats: MOCK_STATS,
          leveled_up: false,
          new_level: 1,
          newly_unlocked_badges: [],
        });
      }
      if (path.includes('/subtasks/sub-wf-2') && init?.method === 'DELETE') {
        return jsonResponse(200, {
          deleted_subtask_id: 'sub-wf-2',
          parent_task_status: 'A Fazer',
          user_stats: MOCK_STATS,
        });
      }
      if (path.endsWith('/tasks/task-wf-1/rebuild') && init?.method === 'POST') {
        return jsonResponse(200, {
          status: 'success',
          preserved_completed_count: 0,
          task: {
            ...tasks[0],
            title: 'Arquitetura Modular Revisada',
            subtasks: [
              {
                id: 'sub-wf-rebuilt',
                task_id: 'task-wf-1',
                text: 'Definir interfaces principais',
                xp_reward: 40,
                estimated_minutes: 5,
                is_quick_win: true,
                completed: false,
                position: 0,
              },
            ],
          },
        });
      }
      if (path.includes('/subtasks/sub-wf-rebuilt') && init?.method === 'PATCH') {
        return jsonResponse(200, {
          subtask: {
            id: 'sub-wf-rebuilt',
            task_id: 'task-wf-1',
            text: 'Definir interfaces principais',
            xp_reward: 40,
            estimated_minutes: 5,
            is_quick_win: true,
            completed: true,
            position: 0,
          },
          parent_task_status: 'Concluído',
          user_stats: {
            ...MOCK_STATS,
            level: 2,
            xp: 10,
            required_xp: 225,
            total_xp: 160,
          },
          leveled_up: true,
          new_level: 2,
          newly_unlocked_badges: [
            {
              code: 'first_step',
              title: 'Primeiro Passo',
              description: 'Concluiu seu primeiro passo.',
              icon: 'bolt',
            },
          ],
        });
      }
      if (path.endsWith('/tasks/task-wf-1') && init?.method === 'DELETE') {
        return jsonResponse(200, { deleted_task_id: 'task-wf-1' });
      }
      return jsonResponse(404, { detail: 'Not found' });
    });

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>
    );

    const card = await screen.findByTestId('task-card-TSK-001');
    expect(within(card).getByTestId('due-date-today')).toBeInTheDocument();

    // 1. Filtros 'today', 'with_due' e estado vazio de filtro
    await user.selectOptions(screen.getByLabelText('Filtrar por prazo'), 'today');
    expect(screen.getByTestId('task-card-TSK-001')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Filtrar por prazo'), 'with_due');
    expect(screen.getByTestId('task-card-TSK-001')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Filtrar tarefas'), 'termo-inexistente');
    expect(screen.getByText('Nenhuma tarefa corresponde aos filtros aplicados.')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Limpar filtros' })[1]);

    // 2. Edita a tarefa via ManualTaskModal (mode='edit')
    await user.click(within(screen.getByTestId('task-card-TSK-001')).getByRole('button', { name: 'Editar Tarefa' }));
    const editDialog = await screen.findByRole('dialog');
    expect(within(editDialog).getByText('Editar Tarefa')).toBeInTheDocument();
    const titleInput = within(editDialog).getByLabelText('Título da Tarefa');
    await user.clear(titleInput);
    await user.type(titleInput, 'Arquitetura Modular Revisada');
    await user.type(within(editDialog).getByLabelText('Descrição (opcional)'), ' com testes');
    await user.selectOptions(within(editDialog).getByLabelText('Dificuldade'), 'Demorado');
    await user.clear(within(editDialog).getByLabelText('Tags (separadas por vírgula)'));
    await user.type(within(editDialog).getByLabelText('Tags (separadas por vírgula)'), 'backend, api');
    await user.click(within(editDialog).getByRole('button', { name: 'Salvar Alterações' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Arquitetura Modular Revisada')).toBeInTheDocument();

    // 3. Adiciona passo manual inline
    const updatedCard = screen.getByTestId('task-card-TSK-001');
    await user.click(within(updatedCard).getByRole('button', { name: /Adicionar passo/i }));
    await user.type(within(updatedCard).getByLabelText('Nome do novo passo'), 'Documentar endpoints');
    await user.type(within(updatedCard).getByLabelText('Minutos do novo passo'), '12');
    await user.click(within(updatedCard).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Documentar endpoints')).toBeInTheDocument();

    // 4. Edita e exclui subtarefa existente (passando pelos callbacks do useTasks)
    await user.click(screen.getByRole('button', { name: 'Editar passo: Revisar contratos REST' }));
    const subEditInput = screen.getByLabelText('Editar texto do passo');
    await user.clear(subEditInput);
    await user.type(subEditInput, 'Revisar contratos OpenAPI');
    await user.click(screen.getByRole('button', { name: 'Salvar passo' }));
    expect(await screen.findByText('Revisar contratos OpenAPI')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Excluir passo: Revisar contratos OpenAPI' }));
    await waitFor(() => {
      expect(screen.queryByText('Revisar contratos OpenAPI')).not.toBeInTheDocument();
    });

    // 5. Reestrutura a tarefa com IA (feedback customizado)
    await user.click(within(screen.getByTestId('task-card-TSK-001')).getByRole('button', { name: /Reestruturar/i }));
    await user.type(
      screen.getByLabelText('Feedback para reestruturar tarefa'),
      'Quero um único passo prático de 5 min'
    );
    await user.click(screen.getByRole('button', { name: 'Gerar Novo Plano' }));
    expect(await screen.findByText('Definir interfaces principais')).toBeInTheDocument();

    // 6. Conclui passo que dispara Level Up Celebration
    await user.click(
      screen.getByRole('checkbox', { name: 'Concluir passo: Definir interfaces principais' })
    );
    expect(await screen.findByText('Nível 2 Alcançado!')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continuar Focado' }));
    await waitFor(() => {
      expect(screen.queryByText('Nível 2 Alcançado!')).not.toBeInTheDocument();
    });

    // 7. Exclui tarefa e dispara pagehide para efetivar DELETE com keepalive
    await user.click(
      within(screen.getByTestId('task-card-TSK-001')).getByRole('button', { name: 'Excluir Tarefa' })
    );
    window.dispatchEvent(new Event('pagehide'));

    await waitFor(() => {
      expect(
        fetchCalls.some((c) => c.path.endsWith('/tasks/task-wf-1') && c.method === 'DELETE')
      ).toBe(true);
    });
  });

  it('opens FocusView empty state when no subtasks are pending and switches to Ollama in SettingsView', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-empty-focus-session');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const path = String(url);
      if (path.endsWith('/auth/me')) {
        return jsonResponse(200, MOCK_USER);
      }
      if (path.endsWith('/user/stats')) {
        return jsonResponse(200, MOCK_STATS);
      }
      if (path.endsWith('/tasks')) {
        return jsonResponse(200, []);
      }
      if (path.endsWith('/focus/recommendation')) {
        return jsonResponse(200, {
          has_recommendation: false,
          reason: 'Nenhuma subtarefa pendente no momento.',
          task: null,
          subtask: null,
        });
      }
      if (path.endsWith('/user/settings') && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, {
          ai_provider: 'groq',
          ai_model: 'openai/gpt-oss-20b',
          ai_style: 'balanced',
          theme: 'dark',
          daily_xp_goal: 150,
          daily_tasks_goal: 3,
          pomodoro_minutes: 25,
          has_custom_api_key: true,
          custom_api_key: 'gsk_...9999',
        });
      }
      if (path.endsWith('/user/settings') && init?.method === 'PATCH') {
        const body = JSON.parse(init.body);
        return jsonResponse(200, {
          ai_provider: body.ai_provider || 'ollama',
          ai_model: body.ai_model || 'llama3.2',
          ai_style: body.ai_style || 'micro',
          theme: body.theme || 'light',
          daily_xp_goal: body.daily_xp_goal || 200,
          daily_tasks_goal: body.daily_tasks_goal || 4,
          pomodoro_minutes: body.pomodoro_minutes || 30,
          has_custom_api_key: false,
          custom_api_key: null,
        });
      }
      if (path.endsWith('/ai/test-connection')) {
        return jsonResponse(503, {
          code: 'AI_UNAVAILABLE',
          detail: 'Ollama indisponível em localhost:11434.',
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

    // Abre Modo Foco sem tarefas pendentes (Sidebar usa <Link>, então role="link")
    await user.click(within(sidebar).getByRole('link', { name: /Foco de IA/i }));
    expect(await screen.findByText('Nenhum passo pendente para focar!')).toBeInTheDocument();

    // Abre Configurações, remove chave salva, troca para Ollama e testa conexão com erro 503
    await user.click(within(sidebar).getByRole('link', { name: /Configurações/i }));
    expect(await screen.findByText(/Salva: gsk_\.\.\.9999/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Remover chave/i }));
    expect(screen.getByText(/Chave será removida ao salvar/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Provedor de IA/i), 'ollama');
    await user.click(screen.getByRole('button', { name: 'qwen2.5' }));
    await user.selectOptions(screen.getByLabelText(/Estilo de Desmembramento/i), 'micro');
    await user.selectOptions(screen.getByLabelText(/Tema Padrão/i), 'light');
    await user.click(screen.getByRole('button', { name: /Testar Conexão com IA/i }));
    expect(await screen.findByTestId('ai-connection-result')).toHaveTextContent(
      /Ollama indisponível/i
    );

    await user.click(screen.getByRole('button', { name: /Salvar Configurações/i }));
    expect(await screen.findByText(/Configurações salvas com sucesso/i)).toBeInTheDocument();
  });
});
