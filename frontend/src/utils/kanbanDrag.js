import { arrayMove } from '@dnd-kit/sortable';

/**
 * Calcula de forma pura o resultado de um arrasto de card no quadro Kanban.
 *
 * Retornos possíveis:
 * - `{ type: 'noop' }`
 * - `{ type: 'blocked_complete', draggedTask, pendingSubtasksCount }`
 * - `{ type: 'reorder', nextTasks, reorderItems }`
 */
export function computeKanbanDragResult(tasks, activeId, overId) {
  if (!overId || !Array.isArray(tasks) || tasks.length === 0) {
    return { type: 'noop' };
  }

  const activeStr = String(activeId);
  const overStr = String(overId);
  if (!activeStr.startsWith('task:')) {
    return { type: 'noop' };
  }

  const draggedId = activeStr.replace(/^task:/, '');
  const draggedTask = tasks.find((t) => String(t.id) === draggedId);
  if (!draggedTask) {
    return { type: 'noop' };
  }

  let targetStatus = draggedTask.status;
  let overTaskId = null;

  if (overStr.startsWith('column:')) {
    targetStatus = overStr.replace(/^column:/, '');
  } else if (overStr.startsWith('task:')) {
    overTaskId = overStr.replace(/^task:/, '');
    const overTask = tasks.find((t) => String(t.id) === overTaskId);
    if (overTask) {
      targetStatus = overTask.status;
    }
  }

  if (draggedId === overTaskId && targetStatus === draggedTask.status) {
    return { type: 'noop' };
  }

  if (targetStatus === 'Concluído' && draggedTask.status !== 'Concluído') {
    const pendingSubtasksCount = (draggedTask.subtasks || []).filter(
      (sub) => !sub.completed
    ).length;
    if (pendingSubtasksCount > 0) {
      return {
        type: 'blocked_complete',
        draggedTask,
        pendingSubtasksCount,
      };
    }
  }

  let nextTasks = [...tasks];

  if (targetStatus === draggedTask.status && overTaskId) {
    const oldIdx = nextTasks.findIndex((t) => String(t.id) === draggedId);
    const newIdx = nextTasks.findIndex((t) => String(t.id) === overTaskId);
    if (oldIdx === -1 || newIdx === -1) {
      return { type: 'noop' };
    }
    nextTasks = arrayMove(nextTasks, oldIdx, newIdx);
  } else {
    const withoutDragged = nextTasks.filter((t) => String(t.id) !== draggedId);
    const updatedDragged = { ...draggedTask, status: targetStatus };

    if (overTaskId) {
      const insertIdx = withoutDragged.findIndex((t) => String(t.id) === overTaskId);
      if (insertIdx !== -1) {
        withoutDragged.splice(insertIdx, 0, updatedDragged);
      } else {
        withoutDragged.push(updatedDragged);
      }
    } else {
      withoutDragged.push(updatedDragged);
    }
    nextTasks = withoutDragged;
  }

  const normalized = nextTasks.map((t, idx) => ({ ...t, position: idx }));
  const reorderItems = normalized.map((t) => ({
    id: t.id,
    position: t.position,
    status: t.status,
  }));

  return {
    type: 'reorder',
    nextTasks: normalized,
    reorderItems,
  };
}
