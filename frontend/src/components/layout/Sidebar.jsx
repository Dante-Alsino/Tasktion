import { NavLink } from 'react-router-dom';

export default function Sidebar({
  userStats,
  user,
  isOpen = false,
  onClose,
  onLogout,
}) {
  const { level = 1, xp = 0, requiredXp = 150, todayXP = 0 } = userStats || {};
  const safeRequired = requiredXp > 0 ? requiredXp : 150;
  const progressPercent = Math.min(100, Math.round((xp / safeRequired) * 100));

  const getNavLinkClass = ({ isActive }) =>
    isActive
      ? 'flex items-center gap-space-md px-space-md py-space-sm rounded-lg transition-all bg-surface-container-high text-on-surface font-headline-sm'
      : 'flex items-center gap-space-md px-space-md py-space-sm rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all';

  const handleLinkClick = () => {
    if (onClose) {
      onClose();
    }
  };

  return (
    <>
      {isOpen && (
        <div
          data-testid="sidebar-backdrop"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
        />
      )}

      <aside
        aria-label="Menu lateral"
        data-open={isOpen ? 'true' : 'false'}
        className={`fixed left-0 top-0 h-full w-sidebar-width bg-surface-container-lowest border-r border-outline-variant/30 z-50 flex flex-col justify-between shadow-[0_1px_8px_rgba(0,0,0,0.06)] transform transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="flex flex-col gap-space-lg pt-space-lg lg:pt-space-xl">
          <div className="px-gutter-desktop flex items-center justify-between">
            <div className="flex items-center gap-space-sm">
              <img src="/logo.svg" alt="Tasktion Logo" className="h-7 w-7 object-contain lg:hidden" />
              <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
                Workspace
              </span>
            </div>

            <div className="flex items-center gap-space-xs">
              <NavLink
                to="/configuracoes"
                onClick={handleLinkClick}
                title="Preferências do Workspace"
                aria-label="Preferências do Workspace"
                className="p-1 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">tune</span>
              </NavLink>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar menu"
                className="lg:hidden p-1 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
          </div>

          <nav className="flex flex-col gap-space-xs px-space-md">
            <NavLink to="/" end onClick={handleLinkClick} className={getNavLinkClass}>
              <span className="material-symbols-outlined text-[20px]">checklist</span>
              <span className="font-body-md text-body-md">Tarefas</span>
            </NavLink>
            <NavLink to="/foco" onClick={handleLinkClick} className={getNavLinkClass}>
              <span className="material-symbols-outlined text-[20px] text-primary">psychology</span>
              <span className="font-body-md text-body-md">Foco de IA</span>
            </NavLink>
            <NavLink to="/progresso" onClick={handleLinkClick} className={getNavLinkClass}>
              <span className="material-symbols-outlined text-[20px]">insights</span>
              <span className="font-body-md text-body-md">Progresso & XP</span>
            </NavLink>
            <NavLink to="/configuracoes" onClick={handleLinkClick} className={getNavLinkClass}>
              <span className="material-symbols-outlined text-[20px]">settings</span>
              <span className="font-body-md text-body-md">Configurações</span>
            </NavLink>
            {user?.is_admin && (
              <NavLink
                to="/admin/diagnostico"
                onClick={handleLinkClick}
                className={getNavLinkClass}
              >
                <span className="material-symbols-outlined text-[20px] text-primary">
                  admin_panel_settings
                </span>
                <span className="font-body-md text-body-md flex-1">Painel de Testes</span>
                <span className="px-1.5 py-0.5 rounded bg-primary-container/30 text-primary font-code-sm text-[10px]">
                  ADMIN
                </span>
              </NavLink>
            )}
          </nav>
        </div>

        <div className="flex flex-col gap-space-sm p-space-md">
          <div className="p-space-base rounded-xl bg-surface-container-low flex flex-col gap-space-xs">
            <div className="flex items-center justify-between text-on-surface-variant">
              <span className="font-label-sm text-label-sm">
                NÍVEL {level.toString().padStart(2, '0')}
              </span>
              <span className="font-code-sm text-code-sm text-primary">{progressPercent}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex justify-between items-center text-outline">
              <span className="font-label-sm text-label-sm">{xp} XP</span>
              <span className="font-label-sm text-label-sm">+{todayXP} hoje</span>
            </div>
          </div>

          {user && (
            <div className="flex items-center justify-between gap-space-xs px-space-sm py-space-xs rounded-xl bg-surface-container-low">
              <div className="min-w-0">
                <p className="font-body-sm text-body-sm text-on-surface font-medium truncate">
                  {user.name}
                </p>
                <p className="font-label-sm text-label-sm text-outline truncate">{user.email}</p>
              </div>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="Sair"
                  title="Sair da conta"
                  className="flex items-center gap-1 px-space-sm py-space-xs rounded-lg text-on-surface-variant hover:text-error hover:bg-surface-container-high font-label-sm text-label-sm transition-colors shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">logout</span>
                  <span>Sair</span>
                </button>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
