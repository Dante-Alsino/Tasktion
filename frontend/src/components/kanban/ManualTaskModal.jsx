import { useState } from 'react';

function toDateInputValue(isoString) {
  if (!isoString) {
    return '';
  }
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function fromDateInputValue(dateStr) {
  if (!dateStr) {
    return null;
  }
  // Define fim do dia local (23:59) em ISO UTC para que o dia inteiro seja válido antes de atrasar
  const localEnd = new Date(`${dateStr}T23:59:00`);
  if (Number.isNaN(localEnd.getTime())) {
    return null;
  }
  return localEnd.toISOString();
}

export default function ManualTaskModal({
  isOpen,
  mode = 'create',
  initialData = null,
  fallbackNotice = '',
  onClose,
  onSaveCreate,
  onSaveEdit,
}) {
  if (!isOpen) {
    return null;
  }

  const formKey = `${mode}:${initialData?.id || 'new'}:${initialData?.title || ''}`;

  return (
    <ManualTaskModalForm
      key={formKey}
      mode={mode}
      initialData={initialData}
      fallbackNotice={fallbackNotice}
      onClose={onClose}
      onSaveCreate={onSaveCreate}
      onSaveEdit={onSaveEdit}
    />
  );
}

function ManualTaskModalForm({
  mode,
  initialData,
  fallbackNotice,
  onClose,
  onSaveCreate,
  onSaveEdit,
}) {
  const isEdit = mode === 'edit';

  const [title, setTitle] = useState(() => initialData?.title || '');
  const [description, setDescription] = useState(() => initialData?.description || '');
  const [difficulty, setDifficulty] = useState(() => initialData?.difficulty || 'Médio');
  const [dueDateStr, setDueDateStr] = useState(() => toDateInputValue(initialData?.due_date));
  const [tagsText, setTagsText] = useState(() =>
    Array.isArray(initialData?.tags) ? initialData.tags.join(', ') : ''
  );
  const [initialStepsText, setInitialStepsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setFormError('Informe um título para a tarefa.');
      return;
    }

    const parsedTags = tagsText
      .split(',')
      .map((t) => t.trim().replace(/^#/, '').trim())
      .filter(Boolean);

    const dueIso = fromDateInputValue(dueDateStr);
    setSaving(true);
    setFormError('');

    try {
      if (isEdit && initialData?.id) {
        await onSaveEdit(initialData.id, {
          title: cleanedTitle,
          description: description.trim() || null,
          difficulty,
          due_date: dueIso,
          tags: parsedTags,
        });
      } else {
        const parsedSubtasks = initialStepsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .map((text) => ({ text, xp_reward: 15 }));

        await onSaveCreate({
          title: cleanedTitle,
          description: description.trim() || null,
          difficulty,
          due_date: dueIso,
          tags: parsedTags,
          subtasks: parsedSubtasks,
        });
      }
      onClose();
    } catch (err) {
      setFormError(err?.detail || 'Não foi possível salvar a tarefa.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-task-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-mobile bg-black/60 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-2xl bg-surface-container-low border border-outline-variant/40 p-space-xl shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-space-sm mb-space-md">
          <h2
            id="manual-task-modal-title"
            className="font-headline-md text-headline-md text-on-surface"
          >
            {isEdit ? 'Editar Tarefa' : 'Criar Tarefa Manualmente'}
          </h2>
          <button
            type="button"
            aria-label="Fechar modal"
            onClick={onClose}
            className="p-1 rounded-lg text-outline hover:text-on-surface hover:bg-surface-container-high transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {fallbackNotice && (
          <div
            role="status"
            className="mb-space-md rounded-xl bg-primary-container/25 border border-primary/30 p-space-sm font-body-sm text-body-sm text-on-surface flex items-start gap-space-xs"
          >
            <span className="material-symbols-outlined text-primary text-[18px] shrink-0 mt-0.5">
              info
            </span>
            <span>
              <strong>Modo Manual (Plano B):</strong> {fallbackNotice} Seu objetivo já foi
              preenchido abaixo para você continuar sem bloqueios.
            </span>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="mb-space-md rounded-xl bg-error-container text-on-error-container p-space-sm font-body-sm text-body-sm"
          >
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-space-base">
          <div className="flex flex-col gap-space-xxs">
            <label
              htmlFor="manual-task-title"
              className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
            >
              Título da Tarefa
            </label>
            <input
              id="manual-task-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Preparar apresentação do projeto"
              className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <div className="flex flex-col gap-space-xxs">
            <label
              htmlFor="manual-task-desc"
              className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
            >
              Descrição (opcional)
            </label>
            <textarea
              id="manual-task-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contexto ou notas rápidas..."
              className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface resize-none focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-base">
            <div className="flex flex-col gap-space-xxs">
              <label
                htmlFor="manual-task-difficulty"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Dificuldade
              </label>
              <select
                id="manual-task-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
              >
                <option value="Fácil">Fácil</option>
                <option value="Médio">Médio</option>
                <option value="Demorado">Demorado</option>
              </select>
            </div>

            <div className="flex flex-col gap-space-xxs">
              <label
                htmlFor="manual-task-due"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Prazo (Due Date)
              </label>
              <input
                id="manual-task-due"
                type="date"
                value={dueDateStr}
                onChange={(e) => setDueDateStr(e.target.value)}
                className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>
          </div>

          <div className="flex flex-col gap-space-xxs">
            <label
              htmlFor="manual-task-tags"
              className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
            >
              Tags (separadas por vírgula)
            </label>
            <input
              id="manual-task-tags"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="Ex.: estudos, backend, urgente"
              className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          {!isEdit && (
            <div className="flex flex-col gap-space-xxs">
              <label
                htmlFor="manual-task-steps"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Passos Iniciais (opcional, um por linha)
              </label>
              <textarea
                id="manual-task-steps"
                rows={3}
                value={initialStepsText}
                onChange={(e) => setInitialStepsText(e.target.value)}
                placeholder={'Definir escopo\nMontar rascunho inicial\nRevisar entrega'}
                className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface resize-none focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-space-sm pt-space-xs">
            <button
              type="button"
              onClick={onClose}
              className="px-space-md py-space-sm rounded-xl text-outline hover:text-on-surface font-body-md text-body-md"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-space-xs px-space-lg py-space-sm rounded-xl bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label-md text-label-md transition-all shadow-sm disabled:opacity-50"
            >
              <span>{saving ? 'Salvando...' : isEdit ? 'Salvar Alterações' : 'Criar Tarefa'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
