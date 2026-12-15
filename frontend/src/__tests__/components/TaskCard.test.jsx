import { DndContext } from '@dnd-kit/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import TaskCard from '../../components/kanban/TaskCard';

function makeSampleTask(overrides = {}) {
  return {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    display_code: 'TSK-001',
    title: 'Implementar autenticação multi-usuário',
    description: 'Isolamento por user_id com JWT.',
    difficulty: 'Demorado',
    status: 'A Fazer',
    position: 0,
    due_date: null,
    tags: ['backend', 'seguranca'],
    total_xp: 60,
    earned_xp: 0,
    subtasks: [
      {
        id: 'sub-1',
        task_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        text: 'Configurar hash Argon2id com salt criptográfico único para todas as senhas',
        xp_reward: 20,
        estimated_minutes: 5,
        is_quick_win: true,
        completed: false,
        position: 0,
      },
      {
        id: 'sub-2',
        task_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        text: 'Escrever testes de integração de login e registro',
        xp_reward: 40,
        estimated_minutes: 25,
        is_quick_win: false,
        completed: false,
        position: 1,
      },
    ],
    ...overrides,
  };
}

function renderCard(task, handlers = {}) {
  const defaultHandlers = {
    onToggleSubtask: vi.fn(),
    onAddSubtask: vi.fn(),
    onEditSubtask: vi.fn().mockResolvedValue(undefined),
    onDeleteSubtask: vi.fn(),
    onReorderSubtasks: vi.fn(),
    onEditTask: vi.fn(),
    onDeleteTask: vi.fn(),
    onRestructureTask: vi.fn(),
    ...handlers,
  };

  render(
    <DndContext>
      <TaskCard task={task} {...defaultHandlers} />
    </DndContext>
  );

  return defaultHandlers;
}

describe('TaskCard unified component (Accordion, Quick Win, Overdue, Inline Subtask CRUD)', () => {
  it('toggles between expanded and collapsed (Accordion) modes keeping progress summary visible', async () => {
    const user = userEvent.setup();
    const task = makeSampleTask();
    renderCard(task);

    expect(screen.getByText('Passos de Ação')).toBeInTheDocument();
    expect(
      screen.getByText(/Configurar hash Argon2id com salt criptográfico único/i)
    ).toBeInTheDocument();

    // Colapsar card
    await user.click(screen.getByRole('button', { name: 'Recolher passos da tarefa' }));

    expect(screen.getByText('Implementar autenticação multi-usuário')).toBeInTheDocument();
    expect(screen.getByText('Passos de Ação')).toBeInTheDocument();
    expect(
      screen.queryByText(/Configurar hash Argon2id com salt criptográfico único/i)
    ).not.toBeInTheDocument();

    // Expandir novamente
    await user.click(screen.getByRole('button', { name: 'Expandir passos da tarefa' }));
    expect(
      screen.getByText(/Configurar hash Argon2id com salt criptográfico único/i)
    ).toBeInTheDocument();
  });

  it('displays Quick Win badge for steps <= 5 min and red overdue alert when due_date is in the past', () => {
    const pastIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const task = makeSampleTask({ due_date: pastIso });
    renderCard(task);

    expect(screen.getByText(/⚡ Vitória Rápida \(5m\)/i)).toBeInTheDocument();
    expect(screen.getByTestId('due-date-overdue')).toHaveTextContent(/Prazo atrasado/i);
  });

  it('supports inline editing and individual deletion of subtasks', async () => {
    const user = userEvent.setup();
    const task = makeSampleTask();
    const handlers = renderCard(task);

    // Edição inline do passo 2
    await user.click(
      screen.getByRole('button', {
        name: 'Editar passo: Escrever testes de integração de login e registro',
      })
    );

    const textInput = screen.getByLabelText('Editar texto do passo');
    await user.clear(textInput);
    await user.type(textInput, 'Cobrir fluxos 401 e 409 nos testes');

    const minInput = screen.getByLabelText('Minutos estimados');
    await user.clear(minInput);
    await user.type(minInput, '4');

    await user.click(screen.getByRole('button', { name: 'Salvar passo' }));

    expect(handlers.onEditSubtask).toHaveBeenCalledWith(task.id, 'sub-2', {
      text: 'Cobrir fluxos 401 e 409 nos testes',
      estimated_minutes: 4,
    });

    // Exclusão individual do passo 1
    await user.click(
      screen.getByRole('button', {
        name: /Excluir passo: Configurar hash Argon2id/i,
      })
    );
    expect(handlers.onDeleteSubtask).toHaveBeenCalledWith(task.id, 'sub-1');
  });
});
