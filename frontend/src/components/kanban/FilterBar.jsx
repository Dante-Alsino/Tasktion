export default function FilterBar({
  filters,
  onChange,
  onReset,
  hasActiveFilters,
  availableTags = [],
  onOpenNewManualTask,
}) {
  const handleField = (field, value) => {
    onChange((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <section
      aria-label="Filtros do quadro Kanban"
      className="w-full mb-space-lg bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-md flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-space-sm"
    >
      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-space-sm flex-1">
        {/* Busca textual local */}
        <div className="relative flex items-center flex-1 min-w-[200px] rounded-xl bg-surface-container-lowest border border-outline-variant/40 px-space-sm py-space-xs focus-within:ring-2 focus-within:ring-primary/40">
          <span className="material-symbols-outlined text-outline text-[18px] mr-space-xs">
            filter_list
          </span>
          <input
            type="text"
            aria-label="Filtrar tarefas"
            placeholder="Filtrar por título, código ou passo..."
            value={filters.search}
            onChange={(e) => handleField('search', e.target.value)}
            className="w-full bg-transparent font-body-sm text-body-sm text-on-surface placeholder:text-outline focus:outline-none"
          />
        </div>

        {/* Filtro de Dificuldade */}
        <select
          aria-label="Filtrar por dificuldade"
          value={filters.difficulty}
          onChange={(e) => handleField('difficulty', e.target.value)}
          className="rounded-xl bg-surface-container-lowest border border-outline-variant/40 px-space-md py-space-xs font-body-sm text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <option value="">Todas as dificuldades</option>
          <option value="Fácil">Fácil</option>
          <option value="Médio">Médio</option>
          <option value="Demorado">Demorado</option>
        </select>

        {/* Filtro de Tag */}
        <select
          aria-label="Filtrar por tag"
          value={filters.tag}
          onChange={(e) => handleField('tag', e.target.value)}
          className="rounded-xl bg-surface-container-lowest border border-outline-variant/40 px-space-md py-space-xs font-body-sm text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <option value="">Todas as tags</option>
          {availableTags.map((tag) => (
            <option key={tag} value={tag}>
              #{tag}
            </option>
          ))}
        </select>

        {/* Filtro de Prazo */}
        <select
          aria-label="Filtrar por prazo"
          value={filters.dueFilter}
          onChange={(e) => handleField('dueFilter', e.target.value)}
          className="rounded-xl bg-surface-container-lowest border border-outline-variant/40 px-space-md py-space-xs font-body-sm text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <option value="all">Todos os prazos</option>
          <option value="overdue">Atrasadas</option>
          <option value="today">Vencem hoje</option>
          <option value="with_due">Com prazo definido</option>
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="px-space-sm py-space-xs rounded-xl text-outline hover:text-on-surface hover:bg-surface-container-high font-label-sm text-label-sm transition-colors"
          >
            Limpar filtros
          </button>
        )}
      </div>

      <div className="flex items-center justify-end shrink-0">
        <button
          type="button"
          onClick={onOpenNewManualTask}
          className="w-full sm:w-auto flex items-center justify-center gap-space-xs px-space-md py-space-xs rounded-xl bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface font-label-md text-label-md transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">add_task</span>
          <span>Nova Tarefa Manual</span>
        </button>
      </div>
    </section>
  );
}
