export default function TaskCard({ 
  id, 
  priorityLabel, 
  priorityColor = "bg-primary", 
  statusText, 
  isUrgent, 
  xp, 
  xpBonus, 
  title, 
  description, 
  progressLabel, 
  progressText, 
  progressPercent, 
  progressColor = "bg-primary", 
  tags, 
  deadline, 
  assigneeInitials 
}) {
  return (
    <article className="break-inside-avoid bg-surface-container-low rounded-2xl p-space-lg transition-all duration-200 hover:bg-surface-container flex flex-col justify-between shadow-sm group">
      <div>
        {/* Header Meta */}
        <div className="flex items-center justify-between gap-space-md mb-space-md">
          <div className="flex items-center gap-space-xs flex-wrap">
            <span className="font-code-sm text-code-sm text-outline tracking-wider">{id}</span>
            <span className="px-space-xs py-space-xxs rounded bg-surface-container-highest text-on-surface-variant font-label-sm text-label-sm">
              {priorityLabel}
            </span>
            <div className={`flex items-center gap-space-xxs px-space-xs py-space-xxs rounded bg-surface-variant font-label-sm text-label-sm ${isUrgent ? 'text-on-surface-variant' : 'text-primary'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${priorityColor} ${!isUrgent ? 'animate-pulse' : ''}`}></span>
              <span>{statusText}</span>
            </div>
          </div>
          <span className="font-code-sm text-code-sm text-primary font-medium bg-primary-container/20 px-space-xs py-space-xxs rounded">
            +{xp} XP {xpBonus && `• ${xpBonus}`}
          </span>
        </div>
        
        {/* Critical Banner Alert (Optional) */}
        {isUrgent && (
          <div className="flex items-center gap-space-sm p-space-sm rounded-xl bg-error-container/30 text-error mb-space-md">
            <span className="material-symbols-outlined text-[18px]">error</span>
            <span className="font-label-md text-label-md">Hoje às 23:59 (Prazo Crítico)</span>
          </div>
        )}

        {/* Title & Context */}
        <h3 className="font-headline-md text-headline-md text-on-surface group-hover:text-primary transition-colors mb-space-xs">
          {title}
        </h3>
        <p className="font-body-md text-body-md text-outline mb-space-lg">
          {description}
        </p>

        {/* Minimal Linear Step Progress */}
        <div className="bg-surface-container-lowest p-space-md rounded-xl mb-space-lg">
          <div className="flex items-center justify-between text-outline mb-space-xs">
            <span className="font-body-sm text-body-sm text-on-surface-variant">{progressLabel}</span>
            <span className={`font-code-sm text-code-sm ${isUrgent ? 'text-error' : 'text-primary'}`}>
              {progressText}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
            <div className={`h-full ${progressColor} rounded-full transition-all duration-300`} style={{ width: `${progressPercent}%` }}></div>
          </div>
        </div>
      </div>

      {/* Footer / Action Row */}
      <div className="flex items-center justify-between pt-space-md mt-space-xs">
        <div className="flex items-center gap-space-xs">
          {tags.map((tag, index) => (
            <span key={index} className="px-space-xs py-space-xxs rounded bg-surface-container text-on-surface-variant font-code-sm text-code-sm">
              {tag}
            </span>
          ))}
        </div>
        
        {isUrgent ? (
          <button className="flex items-center gap-space-xs px-space-md py-space-xs rounded-xl bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface font-label-md text-label-md transition-all" type="button">
            <span className="material-symbols-outlined text-[16px]">play_arrow</span>
            <span>Iniciar Foco</span>
          </button>
        ) : (
          <div className="flex items-center gap-space-md">
            <div className="flex items-center gap-space-xxs text-outline font-body-sm text-body-sm">
              <span className="material-symbols-outlined text-[16px]">schedule</span>
              <span>{deadline}</span>
            </div>
            {assigneeInitials && (
              <div className="w-7 h-7 rounded-full bg-surface-bright flex items-center justify-center text-on-surface font-label-sm text-label-sm shadow-sm">
                {assigneeInitials}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
