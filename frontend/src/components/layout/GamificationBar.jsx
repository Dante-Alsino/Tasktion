export default function GamificationBar({ userStats }) {
  const {
    xp = 0,
    requiredXp = 150,
    level = 1,
    todayXP = 0,
    streak = 0,
    record = 0,
    todayTasks = 0,
    totalTasksToDoToday = 0,
  } = userStats || {};

  const safeRequired = requiredXp > 0 ? requiredXp : 150;
  const progressPercent = Math.min(100, Math.round((xp / safeRequired) * 100));
  const xpLeftForNextLevel = Math.max(0, safeRequired - xp);

  return (
    <section className="w-full mb-space-xl">
      <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-base shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-space-lg items-center">
          {/* Metric 1: Daily XP Progress */}
          <div className="flex items-center gap-space-base min-w-0">
            <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 44 44">
                <circle
                  className="text-surface-variant"
                  cx="22"
                  cy="22"
                  fill="none"
                  r="18"
                  stroke="currentColor"
                  strokeWidth="3"
                />
                <circle
                  className="text-primary"
                  cx="22"
                  cy="22"
                  fill="none"
                  r="18"
                  stroke="currentColor"
                  strokeDasharray="113.1"
                  strokeDashoffset={113.1 - (113.1 * progressPercent) / 100}
                  strokeLinecap="round"
                  strokeWidth="3.5"
                  style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                />
              </svg>
              <span className="material-symbols-outlined absolute text-primary text-[18px]">
                bolt
              </span>
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <div className="flex items-center gap-space-xs flex-wrap">
                <span className="font-headline-sm text-headline-sm text-on-surface">{todayXP}</span>
                <span className="font-body-sm text-body-sm text-outline">XP ganhos hoje</span>
                <span className="px-space-xs py-space-xxs rounded bg-primary-container/30 text-primary font-code-sm text-code-sm">
                  Lvl {level + 1} em {xpLeftForNextLevel} XP
                </span>
              </div>
              <div className="w-full max-w-44 h-1.5 rounded-full bg-surface-variant overflow-hidden mt-space-xs">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Metric 2: Velocity & Streak */}
          <div className="flex items-center gap-space-base min-w-0">
            <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-secondary shrink-0">
              <span
                className="material-symbols-outlined text-[20px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                local_fire_department
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-space-xs flex-wrap">
                <span className="font-headline-sm text-headline-sm text-on-surface">
                  {streak} Dias
                </span>
                <span className="px-space-xs py-space-xxs rounded bg-surface-container-highest text-secondary font-label-sm text-label-sm">
                  Recorde: {record}
                </span>
              </div>
              <span className="font-body-sm text-body-sm text-outline">
                {streak > 0
                  ? 'Ritmo constante • Foco em progresso'
                  : 'Conclua passos hoje para iniciar sua ofensiva!'}
              </span>
            </div>
          </div>

          {/* Metric 3: Active Throughput */}
          <div className="flex items-center justify-between md:justify-end gap-space-lg">
            <div className="flex flex-col md:text-right">
              <span className="font-label-sm text-label-sm text-outline uppercase tracking-wider">
                Concluídas Hoje
              </span>
              <span className="font-headline-sm text-headline-sm text-on-surface">
                {todayTasks} {totalTasksToDoToday > 0 ? `de ${totalTasksToDoToday}` : ''} tarefas
              </span>
            </div>
            <div className="flex items-center gap-space-xs shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse" />
              <span className="font-code-sm text-code-sm text-primary">Sincronizado</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
