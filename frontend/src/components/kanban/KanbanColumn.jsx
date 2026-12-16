import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import TaskCard from './TaskCard';

export default function KanbanColumn({
  status,
  title,
  tasks,
  accentType = 'default', // 'default' | 'active' | 'done'
  onToggleSubtask,
  onAddSubtask,
  onEditSubtask,
  onDeleteSubtask,
  onReorderSubtasks,
  onEditTask,
  onDeleteTask,
  onRestructureTask,
  onStartFocus,
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column:${status}`,
    data: { type: 'column', status },
  });

  const isDone = accentType === 'done';
  const isActive = accentType === 'active';

  return (
    <div
      ref={setNodeRef}
      data-testid={`kanban-column-${status}`}
      className={`flex flex-col min-w-0 rounded-2xl transition-colors p-space-xs ${
        isOver ? 'bg-primary-container/15 ring-2 ring-primary/40' : ''
      }`}
    >
      <div
        className={`flex items-center justify-between mb-space-md px-space-xs ${
          isDone ? 'opacity-75' : ''
        }`}
      >
        {isActive ? (
          <span className="font-headline-sm text-headline-sm text-primary flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            {title}
          </span>
        ) : isDone ? (
          <span className="font-headline-sm text-headline-sm text-on-surface-variant flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">done_all</span>
            {title}
          </span>
        ) : (
          <span className="font-headline-sm text-headline-sm text-on-surface">{title}</span>
        )}

        <span
          className={`px-space-xs py-space-xxs rounded-full font-code-sm text-code-sm ${
            isActive
              ? 'bg-primary-container/30 text-primary'
              : 'bg-surface-container text-on-surface-variant'
          }`}
        >
          {tasks.length}
        </span>
      </div>

      <SortableContext
        items={tasks.map((t) => `task:${t.id}`)}
        strategy={verticalListSortingStrategy}
      >
        <div className={`min-h-[120px] ${isDone ? 'opacity-85' : ''}`}>
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onToggleSubtask={onToggleSubtask}
              onAddSubtask={onAddSubtask}
              onEditSubtask={onEditSubtask}
              onDeleteSubtask={onDeleteSubtask}
              onReorderSubtasks={onReorderSubtasks}
              onEditTask={onEditTask}
              onDeleteTask={onDeleteTask}
              onRestructureTask={onRestructureTask}
              onStartFocus={onStartFocus}
            />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}
