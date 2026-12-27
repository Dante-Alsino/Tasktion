import { describe, expect, it } from 'vitest';
import { computeKanbanDragResult } from '../../utils/kanbanDrag';

const SAMPLE_TASKS = [
  {
    id: 't1',
    title: 'Card A Fazer com pendências',
    status: 'A Fazer',
    position: 0,
    subtasks: [
      { id: 's1', completed: false },
      { id: 's2', completed: true },
    ],
  },
  {
    id: 't2',
    title: 'Card A Fazer sem subtarefas',
    status: 'A Fazer',
    position: 1,
    subtasks: [],
  },
  {
    id: 't3',
    title: 'Card Em Andamento',
    status: 'Em Andamento',
    position: 2,
    subtasks: [{ id: 's3', completed: true }],
  },
];

describe('computeKanbanDragResult (Kanban Drag-and-Drop)', () => {
  it('returns noop for missing overId, non-task activeId, unknown task, or same spot', () => {
    expect(computeKanbanDragResult(SAMPLE_TASKS, 'task:t1', null)).toEqual({ type: 'noop' });
    expect(computeKanbanDragResult(SAMPLE_TASKS, 'subtask:s1', 'column:A Fazer')).toEqual({
      type: 'noop',
    });
    expect(computeKanbanDragResult(SAMPLE_TASKS, 'task:ghost', 'column:Em Andamento')).toEqual({
      type: 'noop',
    });
    expect(computeKanbanDragResult(SAMPLE_TASKS, 'task:t1', 'task:t1')).toEqual({ type: 'noop' });
  });

  it('reorders cards within the same column and normalizes positions', () => {
    const res = computeKanbanDragResult(SAMPLE_TASKS, 'task:t1', 'task:t2');
    expect(res.type).toBe('reorder');
    expect(res.nextTasks.map((t) => t.id)).toEqual(['t2', 't1', 't3']);
    expect(res.reorderItems).toEqual([
      { id: 't2', position: 0, status: 'A Fazer' },
      { id: 't1', position: 1, status: 'A Fazer' },
      { id: 't3', position: 2, status: 'Em Andamento' },
    ]);
  });

  it('moves a card to another column when dropped on column target or another card', () => {
    const onCol = computeKanbanDragResult(SAMPLE_TASKS, 'task:t1', 'column:Em Andamento');
    expect(onCol.type).toBe('reorder');
    expect(onCol.nextTasks.find((t) => t.id === 't1')?.status).toBe('Em Andamento');

    const onCard = computeKanbanDragResult(SAMPLE_TASKS, 'task:t2', 'task:t3');
    expect(onCard.type).toBe('reorder');
    expect(onCard.nextTasks.map((t) => t.id)).toEqual(['t1', 't2', 't3']);
    expect(onCard.nextTasks.find((t) => t.id === 't2')?.status).toBe('Em Andamento');
  });

  it('blocks dragging a card with pending subtasks directly into Concluído', () => {
    const res = computeKanbanDragResult(SAMPLE_TASKS, 'task:t1', 'column:Concluído');
    expect(res.type).toBe('blocked_complete');
    expect(res.pendingSubtasksCount).toBe(1);
    expect(res.draggedTask.id).toBe('t1');
  });

  it('allows dragging cards with zero subtasks or all subtasks completed into Concluído', () => {
    const noSubs = computeKanbanDragResult(SAMPLE_TASKS, 'task:t2', 'column:Concluído');
    expect(noSubs.type).toBe('reorder');
    expect(noSubs.nextTasks.find((t) => t.id === 't2')?.status).toBe('Concluído');

    const allDone = computeKanbanDragResult(SAMPLE_TASKS, 'task:t3', 'column:Concluído');
    expect(allDone.type).toBe('reorder');
    expect(allDone.nextTasks.find((t) => t.id === 't3')?.status).toBe('Concluído');
  });
});
