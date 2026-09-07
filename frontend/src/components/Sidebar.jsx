export default function Sidebar({ userStats }) {
  const { level, xp, requiredXp, todayXP } = userStats;
  const progressPercent = Math.min(100, Math.round((xp / requiredXp) * 100));

  return (
    <aside className="fixed left-0 top-0 h-full w-sidebar-width bg-surface-container-lowest z-40 flex flex-col justify-between shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
      <div className="flex flex-col gap-space-lg pt-space-xl">
        <div className="px-gutter-desktop flex items-center justify-between">
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">Workspace</span>
          <button className="text-on-surface-variant hover:text-on-surface transition-colors">
            <span className="material-symbols-outlined text-[18px]">tune</span>
          </button>
        </div>
        <nav className="flex flex-col gap-space-xs px-space-md" data-active-classes="bg-surface-container-high text-on-surface font-headline-sm">
          <a aria-current="page" className="flex items-center gap-space-md px-space-md py-space-sm rounded-lg transition-all bg-surface-container-high text-on-surface font-headline-sm" data-path="todas-as-tarefas" href="#">
            <span className="material-symbols-outlined text-[20px]">checklist</span>
            <span className="font-body-md text-body-md">Tarefas</span>
          </a>
          <a className="flex items-center gap-space-md px-space-md py-space-sm rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all" data-path="foco-de-ia" href="#">
            <span className="material-symbols-outlined text-[20px] text-primary">psychology</span>
            <span className="font-body-md text-body-md">Foco de IA</span>
          </a>
          <a className="flex items-center gap-space-md px-space-md py-space-sm rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all" data-path="analytics-e-xp" href="#">
            <span className="material-symbols-outlined text-[20px]">insights</span>
            <span className="font-body-md text-body-md">Progresso & XP</span>
          </a>
          <a className="flex items-center gap-space-md px-space-md py-space-sm rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all" data-path="configuracoes" href="#">
            <span className="material-symbols-outlined text-[20px]">settings</span>
            <span className="font-body-md text-body-md">Configurações</span>
          </a>
        </nav>
      </div>
      <div className="p-space-base m-space-md rounded-xl bg-surface-container-low flex flex-col gap-space-xs">
        <div className="flex items-center justify-between text-on-surface-variant">
          <span className="font-label-sm text-label-sm">NÍVEL {level.toString().padStart(2, '0')}</span>
          <span className="font-code-sm text-code-sm text-primary">{progressPercent}%</span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
          <div className="h-full bg-primary-container rounded-full transition-all duration-500" style={{ width: `${progressPercent}%` }}></div>
        </div>
        <div className="flex justify-between items-center text-outline">
          <span className="font-label-sm text-label-sm">{xp} XP</span>
          <span className="font-label-sm text-label-sm">+{todayXP} hoje</span>
        </div>
      </div>
    </aside>
  );
}
