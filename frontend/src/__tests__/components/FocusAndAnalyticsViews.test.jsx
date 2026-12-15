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
  id: '44444444-4444-4444-4444-444444444444',
  name: 'Linus Torvalds',
  email: 'linus@example.com',
  total_xp: 140,
  level: 1,
  xp: 140,
  required_xp: 150,
  streak: 2,
  record_streak: 5,
};

const MOCK_STATS_INITIAL = {
  level: 1,
  xp: 140,
  required_xp: 150,
  total_xp: 140,
  xp_to_next_level: 10,
  progress_percent: 93,
  streak: 2,
  record_streak: 5,
  today_xp: 40,
  today_subtasks: 2,
  today_tasks: 0,
  total_tasks_to_do_today: 1,
  focus_sessions_today: 0,
};

const MOCK_TASKS = [
  {
    id: 'task-focus-1',
    display_code: 'TSK-001',
    title: 'Otimizar Kernel do App',
    description: 'Melhorar latência de renderização',
    difficulty: 'Médio',
    status: 'A Fazer',
    position: 0,
    due_date: null,
    tags: ['performance'],
    total_xp: 20,
    earned_xp: 0,
    subtasks: [
      {
        id: 'sub-focus-1',
        task_id: 'task-focus-1',
        text: 'Executar benchmark inicial',
        xp_reward: 20,
        estimated_minutes: 5,
        is_quick_win: true,
        completed: false,
        position: 0,
      },
    ],
  },
];

function build30DayAnalytics() {
  const days = [];
  for (let i = 29; i >= 0; i -= 1) {
    const dayStr = `2026-12-${String(30 - i).padStart(2, '0')}`;
    days.push({
      activity_date: dayStr,
      xp_earned: i === 0 ? 63 : i === 1 ? 40 : 0,
      subtasks_completed: i <= 1 ? 1 : 0,
      tasks_completed: i === 0 ? 1 : 0,
      focus_sessions: i === 0 ? 1 : 0,
    });
  }
  return {
    user_stats: {
      ...MOCK_STATS_INITIAL,
      level: 2,
      xp: 13,
      required_xp: 225,
      total_xp: 163,
      today_xp: 63,
      today_tasks: 1,
      focus_sessions_today: 1,
    },
    daily_xp_goal: 100,
    daily_tasks_goal: 3,
    daily_xp_progress_percent: 63,
    daily_tasks_progress_percent: 33,
    total_focus_sessions: 1,
    total_subtasks_completed: 3,
    total_tasks_completed: 1,
    last_7_days: days.slice(-7),
    last_30_days: days,
    badges: [
      {
        code: 'first_step',
        title: 'Primeiro Passo',
        description: 'Concluiu sua primeira subtarefa.',
        icon: 'bolt',
        unlocked: true,
        unlocked_at: '2026-12-14T10:00:00Z',
      },
      {
        code: 'focus_initiate',
        title: 'Foco Absoluto',
        description: 'Concluiu um passo dentro de uma sessão do Modo Foco.',
        icon: 'psychology',
        unlocked: true,
        unlocked_at: '2026-12-14T11:00:00Z',
      },
      {
        code: 'streak_7',
        title: '7 Dias de Ofensiva',
        description: 'Manteve 7 dias seguidos de ofensiva.',
        icon: 'whatshot',
        unlocked: false,
        unlocked_at: null,
      },
    ],
  };
}

describe('Phase 7 Views: FocusView (+15% XP & LevelUpCelebration), AnalyticsView (7/30d & Badges), SettingsView (5 AI Providers)', () => {
  it('navigates all 4 Sidebar tabs, completes focus step triggering LevelUpCelebration, renders analytics charts/badges, and tests/saves Gemini settings', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-phase7-session');

    let savedSettings = {
      ai_provider: 'groq',
      ai_model: 'openai/gpt-oss-20b',
      ai_style: 'balanced',
      has_custom_api_key: false,
      custom_api_key: null,
      daily_xp_goal: 100,
      daily_tasks_goal: 3,
      pomodoro_minutes: 25,
      theme: 'dark',
    };

    const recordedCalls = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const path = String(url);
      const method = init?.method || 'GET';
      recordedCalls.push({ method, path, body: init?.body ? JSON.parse(init.body) : null });

      if (path.endsWith('/auth/me')) {
        return jsonResponse(200, MOCK_USER);
      }
      if (path.endsWith('/user/stats')) {
        return jsonResponse(200, MOCK_STATS_INITIAL);
      }
      if (path.endsWith('/tasks') && method === 'GET') {
        return jsonResponse(200, MOCK_TASKS);
      }
      if (path.endsWith('/user/settings') && method === 'GET') {
        return jsonResponse(200, savedSettings);
      }
      if (path.endsWith('/user/settings') && method === 'PATCH') {
        const patch = JSON.parse(init.body);
        savedSettings = {
          ...savedSettings,
          ...patch,
          has_custom_api_key: Boolean(patch.custom_api_key || savedSettings.has_custom_api_key),
          custom_api_key: patch.custom_api_key ? 'AIza****7890' : savedSettings.custom_api_key,
        };
        return jsonResponse(200, savedSettings);
      }
      if (path.endsWith('/focus/recommendation')) {
        return jsonResponse(200, {
          has_recommendation: true,
          task_id: 'task-focus-1',
          task_display_code: 'TSK-001',
          task_title: 'Otimizar Kernel do App',
          task_difficulty: 'Médio',
          subtask_id: 'sub-focus-1',
          subtask_text: 'Executar benchmark inicial',
          estimated_minutes: 5,
          is_quick_win: true,
          base_xp: 20,
          bonus_xp: 3,
          total_focus_xp: 23,
          reason: 'Vitória Rápida (≤ 5 min) ideal para destravar a execução.',
        });
      }
      if (path.endsWith('/focus/complete/sub-focus-1') && method === 'POST') {
        return jsonResponse(200, {
          subtask: { ...MOCK_TASKS[0].subtasks[0], completed: true },
          parent_task_status: 'Concluído',
          base_xp: 20,
          bonus_xp: 3,
          total_xp_awarded: 23,
          user_stats: {
            ...MOCK_STATS_INITIAL,
            level: 2,
            xp: 13,
            required_xp: 225,
            total_xp: 163,
            today_xp: 63,
            today_tasks: 1,
            focus_sessions_today: 1,
          },
          leveled_up: true,
          previous_level: 1,
          new_level: 2,
          newly_unlocked_badges: [
            {
              code: 'focus_initiate',
              title: 'Foco Absoluto',
              description: 'Concluiu um passo dentro de uma sessão do Modo Foco.',
              icon: 'psychology',
              unlocked_at: '2026-12-14T11:00:00Z',
            },
          ],
        });
      }
      if (path.endsWith('/user/analytics')) {
        return jsonResponse(200, build30DayAnalytics());
      }
      if (path.endsWith('/ai/test-connection') && method === 'POST') {
        const body = JSON.parse(init.body);
        return jsonResponse(200, {
          ok: true,
          provider: body.ai_provider,
          model: body.ai_model,
          latency_ms: 142,
          detail: `Conexão com '${body.ai_provider}' (${body.ai_model}) validada com sucesso.`,
        });
      }
      return jsonResponse(404, { detail: 'Not found' });
    });

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>
    );

    // 1. Aba Tarefas carregada
    await screen.findByText('Otimizar Kernel do App');

    // 2. Navega para "Foco de IA", conclui passo com +15% XP e dispara LevelUpCelebration
    const sidebar = screen.getByLabelText('Menu lateral');
    await user.click(within(sidebar).getByRole('link', { name: /Foco de IA/i }));

    expect(await screen.findByText('Modo Foco de IA')).toBeInTheDocument();
    expect(screen.getByText('Executar benchmark inicial')).toBeInTheDocument();
    expect(screen.getByTestId('pomodoro-display')).toHaveTextContent('25:00');

    await user.click(screen.getByRole('button', { name: /Concluir Passo \(\+23 XP\)/i }));

    const celebration = await screen.findByTestId('level-up-celebration');
    expect(celebration).toHaveTextContent('Nível 2 Alcançado!');
    expect(celebration).toHaveTextContent('Foco Absoluto');
    await user.click(within(celebration).getByRole('button', { name: 'Continuar Focado' }));
    expect(screen.queryByTestId('level-up-celebration')).not.toBeInTheDocument();

    // 3. Navega para "Progresso & XP" -> valida gráfico 7d, heatmap 30d e galeria de badges
    await user.click(within(sidebar).getByRole('link', { name: /Progresso & XP/i }));

    expect(await screen.findByTestId('chart-7-days')).toBeInTheDocument();
    const heatmap = screen.getByTestId('heatmap-30-days');
    expect(within(heatmap).getAllByTestId('heatmap-cell')).toHaveLength(30);
    expect(screen.getByTestId('badge-focus_initiate')).toHaveAttribute('data-unlocked', 'true');
    expect(screen.getByTestId('badge-streak_7')).toHaveAttribute('data-unlocked', 'false');

    // 4. Navega para "Configurações" -> seleciona Google Gemini, testa conexão ao vivo e salva
    await user.click(within(sidebar).getByRole('link', { name: /Configurações/i }));

    const providerSelect = await screen.findByLabelText('Provedor de IA');
    expect(within(providerSelect).getByRole('option', { name: 'OpenAI (GPT)' })).toBeInTheDocument();
    expect(within(providerSelect).getByRole('option', { name: 'Google Gemini' })).toBeInTheDocument();

    await user.selectOptions(providerSelect, 'gemini');
    expect(screen.getByLabelText('Modelo')).toHaveValue('gemini-2.5-flash');

    await user.type(screen.getByLabelText('Chave de API Própria (Opcional)'), 'AIzaSyTestKey1234567890');
    await user.click(screen.getByRole('button', { name: /Testar Conexão com IA/i }));

    const connResult = await screen.findByTestId('ai-connection-result');
    expect(connResult).toHaveTextContent("Conexão com 'gemini' (gemini-2.5-flash) validada com sucesso.");

    await user.click(screen.getByRole('button', { name: /Salvar Configurações/i }));

    await waitFor(() => {
      const patchCall = recordedCalls.find(
        (c) => c.method === 'PATCH' && c.path.endsWith('/user/settings')
      );
      expect(patchCall).toBeTruthy();
      expect(patchCall.body.ai_provider).toBe('gemini');
      expect(patchCall.body.ai_model).toBe('gemini-2.5-flash');
      expect(patchCall.body.custom_api_key).toBe('AIzaSyTestKey1234567890');
    });

    expect(await screen.findByText('Salva: AIza****7890')).toBeInTheDocument();
  });
});
