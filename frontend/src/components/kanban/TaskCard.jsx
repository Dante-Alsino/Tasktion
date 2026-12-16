import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState } from 'react';
import { classifyDueDate } from '../../hooks/useTasks';
import SubtaskItem from './SubtaskItem';

function formatDueDateLabel(isoDate) {
  if (!isoDate) {
    return '';
  }
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export default function TaskCard({
  task,
  defaultExpanded = true,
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
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [showAddStep, setShowAddStep] = useState(false);
  const [newStepText, setNewStepText] = useState('');
  const [newStepMinutes, setNewStepMinutes] = useState('');

  const [showRestructure, setShowRestructure] = useState(false);
  const [restructureFeedback, setRestructureFeedback] = useState('');

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `task:${task.id}`,
    data: { type: 'task', task },
  });

  const subtaskSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const cardStyle = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  };

  const subtasks = task.subtasks || [];
  const completedCount = subtasks.filter((t) => t.completed).length;
  const totalCount = subtasks.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const totalXp =
    task.total_xp ?? subtasks.reduce((acc, s) => acc + (s.xp_reward || 0), 0);

  const priorityColors = {
    Fácil: 'bg-primary',
    Médio: 'bg-secondary',
    Demorado: 'bg-error',
  };
  const priorityColor = priorityColors[task.difficulty] || 'bg-primary';
  const displayCode = task.display_code || task.id;

  const dueState = classifyDueDate(task.due_date, task.status);
  const formattedDue = formatDueDateLabel(task.due_date);

  const handleAddSubmit = (e) => {
    e.preventDefault();
    if (newStepText.trim()) {
      const mins = newStepMinutes.trim() ? Number(newStepMinutes.trim()) : null;
      onAddSubtask(
        task.id,
        newStepText.trim(),
        mins && !Number.isNaN(mins) && mins > 0 ? mins : null
      );
      setNewStepText('');
      setNewStepMinutes('');
      setShowAddStep(false);
    }
  };

  const handleRestructureSubmit = (e) => {
    e.preventDefault();
    onRestructureTask(
      task.id,
      restructureFeedback.trim() ||
        'Gere uma abordagem diferente e mais direta para concluir esta tarefa.'
    );
    setRestructureFeedback('');
    setShowRestructure(false);
  };

  const handleSubtaskDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !onReorderSubtasks) {
      return;
    }
    const oldIndex = subtasks.findIndex((s) => `subtask:${s.id}` === active.id);
    const newIndex = subtasks.findIndex((s) => `subtask:${s.id}` === over.id);
    if (oldIndex === -1 || newIndex === -1) {
      return;
    }
    const nextOrdered = arrayMove(subtasks, oldIndex, newIndex);
    onReorderSubtasks(task.id, nextOrdered);
  };

  return (
    <article
      ref={setNodeRef}
      style={cardStyle}
      data-testid={`task-card-${displayCode}`}
      className={`break-inside-avoid bg-surface-container-low rounded-2xl p-space-lg transition-all duration-200 shadow-sm flex flex-col justify-between mb-space-lg border ${
        dueState === 'overdue'
          ? 'border-error/60 ring-1 ring-error/25'
          : dueState === 'due_today'
            ? 'border-secondary/50'
            : 'border-outline-variant/30'
      }`}
    >
      <div>
        {/* Header Meta & Controls */}
        <div className="flex items-center justify-between gap-space-xs mb-space-sm">
          <div className="flex items-center gap-space-xs flex-wrap min-w-0">
            <button
              type="button"
              aria-label={`Arrastar tarefa ${displayCode}`}
              title="Arrastar card"
              className="p-0.5 text-outline hover:text-on-surface cursor-grab active:cursor-grabbing touch-none"
              {...attributes}
              {...listeners}
            >
              <span className="material-symbols-outlined text-[18px]">drag_indicator</span>
            </button>

            <span className="font-code-sm text-code-sm text-outline tracking-wider">
              {displayCode}
            </span>
            <span className="px-space-xs py-space-xxs rounded bg-surface-container-highest text-on-surface-variant font-label-sm text-label-sm">
              {task.difficulty}
            </span>
            <div className="flex items-center gap-space-xxs px-space-xs py-space-xxs rounded bg-surface-variant font-label-sm text-label-sm text-on-surface-variant">
              <span
                className={`w-1.5 h-1.5 rounded-full ${priorityColor} ${
                  task.status === 'Em Andamento' ? 'animate-pulse' : ''
                }`}
              />
              <span>{task.status}</span>
            </div>
            {totalXp > 0 && (
              <span className="px-space-xs py-space-xxs rounded bg-primary-container/25 text-primary font-code-sm text-code-sm">
                +{totalXp} XP
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-label={
                isExpanded ? 'Recolher passos da tarefa' : 'Expandir passos da tarefa'
              }
              title={isExpanded ? 'Recolher card' : 'Expandir card'}
              onClick={() => setIsExpanded((prev) => !prev)}
              className="p-1 rounded-lg text-outline hover:text-on-surface hover:bg-surface-container-high transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]">
                {isExpanded ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {onStartFocus && completedCount < totalCount && (
              <button
                type="button"
                aria-label={`Focar na tarefa ${displayCode}`}
                title="Abrir no Modo Foco (+15% XP)"
                onClick={() => onStartFocus(task)}
                className="p-1 rounded-lg text-primary hover:bg-primary-container/30 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">play_circle</span>
              </button>
            )}

            {onEditTask && (
              <button
                type="button"
                aria-label="Editar Tarefa"
                title="Editar Tarefa"
                onClick={() => onEditTask(task)}
                className="p-1 rounded-lg text-outline hover:text-on-surface hover:bg-surface-container-high transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]">edit</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onDeleteTask(task.id)}
              aria-label="Excluir Tarefa"
              title="Excluir Tarefa"
              className="p-1 rounded-lg text-outline hover:text-error hover:bg-surface-container-high transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">delete</span>
            </button>
          </div>
        </div>

        {/* Alertas Visuais de Prazo (Atrasado / Vence Hoje) */}
        {dueState === 'overdue' && (
          <div
            data-testid="due-date-overdue"
            role="alert"
            className="flex items-center gap-space-xs px-space-sm py-space-xs rounded-xl bg-error-container text-on-error-container mb-space-sm font-label-sm text-label-sm"
          >
            <span className="material-symbols-outlined text-[16px]">error</span>
            <span>Prazo atrasado • {formattedDue}</span>
          </div>
        )}

        {dueState === 'due_today' && (
          <div
            data-testid="due-date-today"
            className="flex items-center gap-space-xs px-space-sm py-space-xs rounded-xl bg-secondary-container/40 text-secondary mb-space-sm font-label-sm text-label-sm"
          >
            <span className="material-symbols-outlined text-[16px]">schedule</span>
            <span>Vence hoje • {formattedDue}</span>
          </div>
        )}

        {/* Título & Descrição */}
        <h3 className="font-headline-md text-headline-md text-on-surface mb-space-xs break-words">
          {task.title}
        </h3>

        {isExpanded && task.description && (
          <p className="font-body-sm text-body-sm text-outline mb-space-sm break-words">
            {task.description}
          </p>
        )}

        {/* Tags & Prazo Normal */}
        {((task.tags && task.tags.length > 0) || (formattedDue && dueState === 'upcoming')) && (
          <div className="flex items-center justify-between gap-space-xs flex-wrap mb-space-sm">
            <div className="flex items-center gap-1 flex-wrap">
              {(task.tags || []).map((tag) => (
                <span
                  key={tag}
                  className="px-space-xs py-0.5 rounded bg-surface-container text-on-surface-variant font-code-sm text-code-sm"
                >
                  #{String(tag).replace(/^#/, '')}
                </span>
              ))}
            </div>
            {formattedDue && dueState === 'upcoming' && (
              <span className="inline-flex items-center gap-1 font-label-sm text-label-sm text-outline">
                <span className="material-symbols-outlined text-[14px]">event</span>
                {formattedDue}
              </span>
            )}
          </div>
        )}

        {/* Barra de Progresso Linear (visível tanto colapsado quanto expandido) */}
        <div
          className={`bg-surface-container-lowest p-space-md rounded-xl mt-space-sm ${
            isExpanded ? 'mb-space-md' : ''
          }`}
        >
          <div className="flex items-center justify-between text-outline mb-space-xs gap-space-xs">
            <span className="font-body-sm text-body-sm text-on-surface-variant">
              Passos de Ação
            </span>
            <span
              className={`font-code-sm text-code-sm ${
                dueState === 'overdue' ? 'text-error' : 'text-primary'
              }`}
            >
              {completedCount} / {totalCount} concluídos ({progressPercent}%)
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                dueState === 'overdue' ? 'bg-error' : 'bg-primary'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Conteúdo Expandido (Accordion) */}
        {isExpanded && totalCount > 0 && (
          <DndContext
            sensors={subtaskSensors}
            collisionDetection={closestCenter}
            onDragEnd={handleSubtaskDragEnd}
          >
            <SortableContext
              items={subtasks.map((s) => `subtask:${s.id}`)}
              strategy={verticalListSortingStrategy}
            >
              <div className="flex flex-col gap-space-sm mb-space-md">
                {subtasks.map((subtask) => (
                  <SubtaskItem
                    key={subtask.id}
                    taskId={task.id}
                    subtask={subtask}
                    onToggle={onToggleSubtask}
                    onEdit={onEditSubtask}
                    onDelete={onDeleteSubtask}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {isExpanded && showAddStep && (
        <form onSubmit={handleAddSubmit} className="flex flex-wrap gap-2 mb-space-md">
          <input
            type="text"
            autoFocus
            aria-label="Nome do novo passo"
            className="flex-1 min-w-[140px] bg-surface-container-highest rounded-lg px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
            placeholder="Nome do passo..."
            value={newStepText}
            onChange={(e) => setNewStepText(e.target.value)}
          />
          <input
            type="number"
            min="1"
            max="480"
            aria-label="Minutos do novo passo"
            className="w-20 bg-surface-container-highest rounded-lg px-2 py-2 text-sm text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
            placeholder="Min"
            value={newStepMinutes}
            onChange={(e) => setNewStepMinutes(e.target.value)}
          />
          <button
            type="submit"
            className="bg-primary text-on-primary rounded-lg px-3 py-2 text-sm font-medium"
          >
            Salvar
          </button>
          <button
            type="button"
            onClick={() => setShowAddStep(false)}
            className="text-outline hover:text-on-surface px-2 text-sm"
          >
            Cancelar
          </button>
        </form>
      )}

      {isExpanded && showRestructure && (
        <form
          onSubmit={handleRestructureSubmit}
          className="flex flex-col gap-2 mb-space-md bg-surface-container-high p-space-sm rounded-xl"
        >
          <span className="font-label-sm text-label-sm text-primary flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
            Como a IA deve reestruturar os passos pendentes?
          </span>
          <textarea
            autoFocus
            aria-label="Feedback para reestruturar tarefa"
            className="w-full bg-surface-container-lowest rounded-lg px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-1 focus:ring-primary resize-none h-16"
            placeholder="Ex: Passos mais curtos de 5 min, focado em prática..."
            value={restructureFeedback}
            onChange={(e) => setRestructureFeedback(e.target.value)}
          />
          <div className="flex justify-end gap-2 mt-1">
            <button
              type="button"
              onClick={() => setShowRestructure(false)}
              className="text-outline hover:text-on-surface px-3 py-1.5 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="bg-primary text-on-primary rounded-lg px-4 py-1.5 text-sm font-medium"
            >
              Gerar Novo Plano
            </button>
          </div>
        </form>
      )}

      {isExpanded && (
        <div className="flex items-center justify-between gap-space-sm pt-space-xs flex-wrap">
          <button
            onClick={() => {
              setShowAddStep(true);
              setShowRestructure(false);
            }}
            className="flex items-center gap-space-xs px-space-md py-space-xs rounded-xl bg-surface-container-high hover:bg-surface-variant text-on-surface-variant hover:text-on-surface font-body-sm text-body-sm transition-colors"
            type="button"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Adicionar passo</span>
          </button>
          <button
            onClick={() => {
              setShowRestructure(true);
              setShowAddStep(false);
            }}
            className="flex items-center gap-space-xs px-space-md py-space-xs rounded-xl bg-primary-container/30 hover:bg-primary-container text-primary hover:text-on-primary-container font-label-md text-label-md transition-all"
            type="button"
          >
            <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
            <span>Reestruturar</span>
          </button>
        </div>
      )}
    </article>
  );
}
