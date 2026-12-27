import {
  closestCorners,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import FilterBar from '../components/kanban/FilterBar';
import KanbanColumn from '../components/kanban/KanbanColumn';
import { useToast } from '../contexts/ToastContext';
import { computeKanbanDragResult } from '../utils/kanbanDrag';

const COLUMNS = [
  { status: 'A Fazer', title: 'A Fazer', accentType: 'default' },
  { status: 'Em Andamento', title: 'Em Andamento', accentType: 'active' },
  { status: 'Concluído', title: 'Concluído', accentType: 'done' },
];

export default function KanbanView({
  tasks,
  filteredTasks,
  availableTags,
  filters,
  onChangeFilters,
  onResetFilters,
  hasActiveFilters,
  aiClarification,
  isProcessing,
  onToggleSubtask,
  onAddSubtask,
  onEditSubtask,
  onDeleteSubtask,
  onReorderSubtasks,
  onReorderTasks,
  onEditTask,
  onDeleteTask,
  onRestructureTask,
  onStartFocus,
  onOpenNewManualTask,
}) {
  const toast = useToast();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleCardDragEnd = (event) => {
    const { active, over } = event;
    const outcome = computeKanbanDragResult(tasks, active?.id, over?.id);

    if (outcome.type === 'blocked_complete') {
      toast.warning(
        `Conclua os ${outcome.pendingSubtasksCount} passo(s) pendente(s) deste card para movê-lo a Concluído e contabilizar XP e ofensiva corretamente.`
      );
      return;
    }

    if (outcome.type === 'reorder') {
      onReorderTasks(outcome.nextTasks, outcome.reorderItems);
    }
  };

  if (tasks.length === 0 && !aiClarification && !isProcessing) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="w-20 h-20 rounded-full bg-surface-container-high flex items-center justify-center text-outline mb-space-lg">
          <span className="material-symbols-outlined text-[40px]">check_circle</span>
        </div>
        <h2 className="font-display-xl-mobile text-display-xl-mobile text-on-surface mb-space-md">
          Sua mesa está limpa.
        </h2>
        <p className="font-body-lg text-body-lg text-outline max-w-md mb-space-lg">
          Use a barra acima para definir seu próximo objetivo com IA ou crie uma tarefa
          manualmente.
        </p>
        <button
          type="button"
          onClick={onOpenNewManualTask}
          className="flex items-center gap-space-xs px-space-lg py-space-sm rounded-xl bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface font-label-md text-label-md transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">add_task</span>
          <span>Criar Tarefa Manual</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full">
      <FilterBar
        filters={filters}
        onChange={onChangeFilters}
        onReset={onResetFilters}
        hasActiveFilters={hasActiveFilters}
        availableTags={availableTags}
        onOpenNewManualTask={onOpenNewManualTask}
      />

      {filteredTasks.length === 0 && hasActiveFilters ? (
        <div className="flex flex-col items-center justify-center py-16 text-center bg-surface-container-low rounded-2xl border border-outline-variant/30">
          <span className="material-symbols-outlined text-outline text-[36px] mb-space-sm">
            search_off
          </span>
          <p className="font-headline-sm text-headline-sm text-on-surface mb-space-xs">
            Nenhuma tarefa corresponde aos filtros aplicados.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-space-sm px-space-md py-space-xs rounded-xl bg-primary-container text-on-primary-container font-label-md text-label-md"
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragEnd={handleCardDragEnd}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-space-lg">
            {COLUMNS.map((col) => (
              <KanbanColumn
                key={col.status}
                status={col.status}
                title={col.title}
                accentType={col.accentType}
                tasks={filteredTasks.filter((t) => t.status === col.status)}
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
        </DndContext>
      )}
    </div>
  );
}
