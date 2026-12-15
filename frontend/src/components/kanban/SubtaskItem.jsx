import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState } from 'react';

export default function SubtaskItem({
  taskId,
  subtask,
  onToggle,
  onEdit,
  onDelete,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(subtask.text);
  const [draftMinutes, setDraftMinutes] = useState(
    subtask.estimated_minutes ? String(subtask.estimated_minutes) : ''
  );

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `subtask:${subtask.id}`,
    data: { type: 'subtask', taskId, subtaskId: subtask.id },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const isQuickWin =
    Boolean(subtask.is_quick_win) ||
    (subtask.estimated_minutes !== null &&
      subtask.estimated_minutes !== undefined &&
      subtask.estimated_minutes <= 5);

  const startEdit = (e) => {
    e.stopPropagation();
    setDraftText(subtask.text);
    setDraftMinutes(subtask.estimated_minutes ? String(subtask.estimated_minutes) : '');
    setIsEditing(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    const cleaned = draftText.trim();
    if (!cleaned) {
      return;
    }
    const parsedMinutes = draftMinutes.trim() ? Number(draftMinutes.trim()) : null;
    await onEdit(taskId, subtask.id, {
      text: cleaned,
      estimated_minutes:
        parsedMinutes && !Number.isNaN(parsedMinutes) && parsedMinutes > 0
          ? parsedMinutes
          : null,
    });
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <form
        ref={setNodeRef}
        style={style}
        onSubmit={handleEditSubmit}
        className="flex flex-col gap-space-xs p-space-sm rounded-xl bg-surface-container-high border border-primary/40"
      >
        <input
          type="text"
          aria-label="Editar texto do passo"
          autoFocus
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          className="w-full rounded-lg bg-surface-container-lowest border border-outline-variant/50 px-space-sm py-1.5 font-body-sm text-body-sm text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <div className="flex items-center justify-between gap-space-xs flex-wrap">
          <div className="flex items-center gap-1">
            <input
              type="number"
              min="1"
              max="480"
              aria-label="Minutos estimados"
              placeholder="Min"
              value={draftMinutes}
              onChange={(e) => setDraftMinutes(e.target.value)}
              className="w-20 rounded-lg bg-surface-container-lowest border border-outline-variant/50 px-2 py-1 font-code-sm text-code-sm text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <span className="font-label-sm text-label-sm text-outline">min</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-2 py-1 rounded-lg text-outline hover:text-on-surface font-label-sm text-label-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-3 py-1 rounded-lg bg-primary text-on-primary font-label-sm text-label-sm"
            >
              Salvar passo
            </button>
          </div>
        </div>
      </form>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="group/item flex items-start justify-between p-space-sm rounded-xl bg-surface-container hover:bg-surface-container-high transition-colors gap-space-xs"
    >
      <div className="flex items-start gap-space-xs sm:gap-space-sm min-w-0 flex-1">
        {/* Handle de Reordenação */}
        <button
          type="button"
          aria-label={`Reordenar passo: ${subtask.text}`}
          className="mt-0.5 p-0.5 text-outline/60 hover:text-on-surface cursor-grab active:cursor-grabbing shrink-0 touch-none"
          {...attributes}
          {...listeners}
        >
          <span className="material-symbols-outlined text-[16px]">drag_indicator</span>
        </button>

        {/* Checkbox Acessível */}
        <button
          type="button"
          role="checkbox"
          aria-checked={Boolean(subtask.completed)}
          aria-label={`Concluir passo: ${subtask.text}`}
          onClick={() => onToggle(taskId, subtask.id)}
          className={`w-5 h-5 mt-0.5 rounded-full flex items-center justify-center shrink-0 transition-transform hover:scale-105 ${
            subtask.completed
              ? 'bg-primary text-on-primary'
              : 'bg-surface-variant text-outline hover:text-on-surface'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[14px] transition-opacity ${
              subtask.completed ? 'opacity-100' : 'opacity-0 group-hover/item:opacity-100'
            }`}
          >
            check
          </span>
        </button>

        {/* Texto Completo sem truncate + Badge Vitória Rápida */}
        <div
          onClick={() => onToggle(taskId, subtask.id)}
          className="flex flex-col gap-1 min-w-0 flex-1 cursor-pointer"
        >
          <span
            className={`font-body-md text-body-md break-words ${
              subtask.completed
                ? 'text-on-surface line-through opacity-60'
                : 'text-on-surface'
            }`}
          >
            {subtask.text}
          </span>

          <div className="flex items-center gap-space-xs flex-wrap">
            {isQuickWin && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-primary-container/35 text-primary font-label-sm text-label-sm">
                ⚡ Vitória Rápida{subtask.estimated_minutes ? ` (${subtask.estimated_minutes}m)` : ''}
              </span>
            )}
            {!isQuickWin && subtask.estimated_minutes && (
              <span className="inline-flex items-center gap-0.5 font-code-sm text-code-sm text-outline">
                <span className="material-symbols-outlined text-[12px]">schedule</span>
                {subtask.estimated_minutes}m
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Ações laterais + XP */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          aria-label={`Editar passo: ${subtask.text}`}
          title="Editar passo"
          onClick={startEdit}
          className="p-1 rounded-md text-outline hover:text-on-surface hover:bg-surface-container-highest opacity-80 sm:opacity-0 sm:group-hover/item:opacity-100 focus:opacity-100 transition-opacity"
        >
          <span className="material-symbols-outlined text-[15px]">edit</span>
        </button>
        <button
          type="button"
          aria-label={`Excluir passo: ${subtask.text}`}
          title="Excluir passo"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(taskId, subtask.id);
          }}
          className="p-1 rounded-md text-outline hover:text-error hover:bg-surface-container-highest opacity-80 sm:opacity-0 sm:group-hover/item:opacity-100 focus:opacity-100 transition-opacity"
        >
          <span className="material-symbols-outlined text-[15px]">close</span>
        </button>
        <span
          className={`font-code-sm text-code-sm px-space-xs py-space-xxs rounded ${
            subtask.completed
              ? 'text-outline bg-surface-container-highest'
              : 'text-primary bg-primary-container/30'
          }`}
        >
          +{subtask.xp_reward} XP
        </span>
      </div>
    </div>
  );
}
