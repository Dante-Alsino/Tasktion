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
  id: '55555555-5555-5555-5555-555555555555',
  name: 'Dante Alsino',
  email: 'dante@example.com',
  is_admin: true,
  total_xp: 50,
  level: 1,
  xp: 50,
  required_xp: 150,
  streak: 1,
  record_streak: 2,
};

const MOCK_STATS = {
  level: 1,
  xp: 50,
  required_xp: 150,
  total_xp: 50,
  xp_to_next_level: 100,
  progress_percent: 33,
  streak: 1,
  record_streak: 2,
  today_xp: 50,
  today_subtasks: 1,
  today_tasks: 0,
  total_tasks_to_do_today: 0,
  focus_sessions_today: 0,
};

describe('WeeklyPlannerModal — Cronogramar a Semana com IA (F-02)', () => {
  it('opens from Header button, runs clarification, lets user edit/remove draft cards, and saves batch to Kanban', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-weekly-session');

    let weeklyCalls = 0;
    let savedBatchPayload = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const path = String(url);
      const method = init?.method || 'GET';

      if (path.endsWith('/auth/me')) {
        return jsonResponse(200, MOCK_USER);
      }
      if (path.endsWith('/user/stats')) {
        return jsonResponse(200, MOCK_STATS);
      }
      if (path.endsWith('/user/settings')) {
        return jsonResponse(200, { pomodoro_minutes: 25 });
      }
      if (path.endsWith('/tasks') && method === 'GET') {
        return jsonResponse(200, []);
      }
      if (path.endsWith('/ai/weekly-plan') && method === 'POST') {
        weeklyCalls += 1;
        if (weeklyCalls === 1) {
          return jsonResponse(200, {
            status: 'clarification_needed',
            questions: ['Qual é a entrega mais urgente da semana?'],
            week_summary: '',
            cards: [],
            existing_open_tasks_count: 0,
            provider: 'groq',
            model: 'openai/gpt-oss-20b',
          });
        }
        return jsonResponse(200, {
          status: 'success',
          questions: [],
          week_summary: 'Semana estruturada em 3 frentes práticas.',
          existing_open_tasks_count: 0,
          provider: 'groq',
          model: 'openai/gpt-oss-20b',
          cards: [
            {
              suggested_title: 'API de Pagamentos',
              summary_description: 'Finalizar webhooks até quarta.',
              difficulty: 'Demorado',
              suggested_tags: ['backend'],
              due_date: '2026-12-30T23:59:00+00:00',
              subtasks: [
                { text: 'Configurar sandbox', xp_reward: 20, estimated_minutes: 5 },
                { text: 'Validar webhook', xp_reward: 40, estimated_minutes: 25 },
              ],
            },
            {
              suggested_title: 'Revisão de Redes',
              summary_description: 'Estudar para prova.',
              difficulty: 'Médio',
              suggested_tags: ['estudos'],
              due_date: null,
              subtasks: [{ text: 'Resolver lista de exercícios', xp_reward: 30, estimated_minutes: 20 }],
            },
            {
              suggested_title: 'Card para Remover',
              summary_description: 'Extra opcional.',
              difficulty: 'Fácil',
              suggested_tags: [],
              due_date: null,
              subtasks: [{ text: 'Passo opcional', xp_reward: 10, estimated_minutes: 5 }],
            },
          ],
        });
      }
      if (path.endsWith('/tasks/batch') && method === 'POST') {
        savedBatchPayload = JSON.parse(init.body);
        return jsonResponse(
          201,
          savedBatchPayload.tasks.map((t, idx) => ({
            id: `batch-task-${idx + 1}`,
            display_code: `TSK-00${idx + 1}`,
            title: t.title,
            description: t.description,
            difficulty: t.difficulty,
            status: 'A Fazer',
            position: idx,
            due_date: t.due_date,
            tags: t.tags,
            total_xp: t.subtasks.reduce((acc, s) => acc + s.xp_reward, 0),
            earned_xp: 0,
            subtasks: t.subtasks.map((s, sIdx) => ({
              id: `batch-sub-${idx}-${sIdx}`,
              task_id: `batch-task-${idx + 1}`,
              text: s.text,
              xp_reward: s.xp_reward,
              estimated_minutes: s.estimated_minutes,
              is_quick_win: Boolean(s.estimated_minutes && s.estimated_minutes <= 5),
              completed: false,
              position: sIdx,
            })),
          }))
        );
      }
      return jsonResponse(404, { detail: 'Not found' });
    });

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>
    );

    await screen.findByText('Sua mesa está limpa.');

    // Abre o modal pelo botão no Header
    await user.click(screen.getByRole('button', { name: 'Cronogramar Semana' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Cronogramar a Semana com IA')).toBeInTheDocument();

    // Digita objetivo da semana -> dispara clarificação
    await user.type(
      within(dialog).getByLabelText('Objetivos da Semana'),
      'Quero terminar a API de pagamentos até quarta e estudar redes'
    );
    await user.click(within(dialog).getByRole('button', { name: /Gerar Cronograma da Semana/i }));

    // Responde à clarificação
    const clarifyInput = await within(dialog).findByLabelText(
      'Qual é a entrega mais urgente da semana?'
    );
    await user.type(clarifyInput, 'API de pagamentos');
    await user.click(within(dialog).getByRole('button', { name: /Confirmar e Gerar Cards/i }));

    // Pré-visualização com 3 cards carregada
    expect(await within(dialog).findByTestId('weekly-preview-list')).toBeInTheDocument();
    expect(within(dialog).getByText('3 card(s)')).toBeInTheDocument();

    // Edita o título do Card 1 e remove o Card 3
    const card1Title = within(dialog).getByLabelText('Título do Card 1');
    await user.clear(card1Title);
    await user.type(card1Title, 'API de Pagamentos Stripe');

    await user.click(within(dialog).getByRole('button', { name: 'Remover card 3' }));
    expect(within(dialog).getByText('2 card(s)')).toBeInTheDocument();

    // Confirma e adiciona os 2 cards ao Kanban
    await user.click(
      within(dialog).getByRole('button', { name: /Adicionar 2 Card\(s\) ao Kanban/i })
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(savedBatchPayload.tasks).toHaveLength(2);
    expect(savedBatchPayload.tasks[0].title).toBe('API de Pagamentos Stripe');
    expect(screen.getByText('API de Pagamentos Stripe')).toBeInTheDocument();
    expect(screen.getByText('Revisão de Redes')).toBeInTheDocument();
    expect(screen.queryByText('Card para Remover')).not.toBeInTheDocument();
  });
});
