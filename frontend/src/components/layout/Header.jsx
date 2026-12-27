import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../../contexts/ThemeContext';

const ROUTE_NAMES = {
  '/': 'Quadro Kanban',
  '/foco': 'Foco de IA',
  '/progresso': 'Progresso & XP',
  '/configuracoes': 'Configurações',
  '/admin/diagnostico': 'Diagnóstico & Testes',
};

export default function Header({
  userStats,
  user,
  activeTasksCount = 0,
  onAddTask,
  onOpenManualModal,
  onOpenWeeklyPlanner,
  onOpenMenu,
  onLogout,
}) {
  const [inputValue, setInputValue] = useState('');
  const { isDarkMode, toggleTheme } = useTheme();
  const location = useLocation();

  const { level = 1, xp = 0, requiredXp = 150 } = userStats || {};
  const xpRemaining = Math.max(0, requiredXp - xp);
  const currentRouteName = ROUTE_NAMES[location.pathname] || 'Dashboard';
  const userInitial = user?.name ? user.name.trim().charAt(0).toUpperCase() : 'T';

  const handleCreateTask = () => {
    if (inputValue.trim()) {
      onAddTask(inputValue.trim());
      setInputValue('');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleCreateTask();
    }
  };

  return (
    <header className="fixed top-0 left-0 lg:left-sidebar-width right-0 z-30 bg-surface-container-lowest/85 backdrop-blur-xl border-b border-outline-variant/30 shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
      <div className="w-full px-gutter-mobile lg:px-gutter-desktop py-space-sm lg:py-0 lg:h-space-3xl flex flex-wrap md:flex-nowrap items-center justify-between gap-space-sm lg:gap-space-lg">
        {/* Left: Hamburger (Mobile) + Brand */}
        <div className="flex items-center gap-space-sm shrink-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Abrir menu"
            className="lg:hidden p-space-xs rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors"
          >
            <span className="material-symbols-outlined text-[22px]">menu</span>
          </button>
          <img
            alt="Tasktion Logo"
            className="h-8 w-8 object-contain"
            src="/logo.svg"
          />
          <span className="font-headline-sm text-headline-sm text-on-surface tracking-tight">
            Tasktion
          </span>
        </div>

        {/* Right Actions (stays on first row in mobile, far right in desktop) */}
        <div className="flex items-center gap-space-xs sm:gap-space-sm shrink-0 md:order-3">
          <button
            onClick={toggleTheme}
            aria-label="Alternar tema"
            title="Alternar tema"
            className="p-space-xs rounded-full text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors"
            type="button"
          >
            <span className="material-symbols-outlined text-[20px]">
              {isDarkMode ? 'light_mode' : 'dark_mode'}
            </span>
          </button>

          <div className="hidden sm:flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-surface-container-low">
            <span className="material-symbols-outlined text-primary text-[16px]">military_tech</span>
            <span className="font-label-md text-label-md text-primary">
              Lvl {level} • {xp} XP
            </span>
          </div>

          <div
            title={user?.name || 'Perfil'}
            className="w-8 h-8 rounded-full bg-primary text-on-primary font-label-md text-label-md flex items-center justify-center select-none"
          >
            {userInitial}
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sair da conta"
              title="Sair da conta"
              className="hidden sm:flex items-center p-space-xs rounded-full text-on-surface-variant hover:bg-surface-container-high hover:text-error transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]">logout</span>
            </button>
          )}
        </div>

        {/* Center: AI Quick Breakdown Bar (full width second row on mobile, centered on md+) */}
        <div className="w-full md:flex-1 md:max-w-2xl md:mx-auto md:order-2">
          <div className="relative flex items-center w-full rounded-xl bg-surface-container-low px-space-sm sm:px-space-md py-space-xs border border-outline-variant/30 focus-within:ring-2 focus-within:ring-primary/50 transition-shadow">
            <span className="material-symbols-outlined text-outline text-[20px] mr-space-xs sm:mr-space-sm shrink-0">
              search
            </span>
            <input
              aria-label="Qual o seu próximo grande objetivo?"
              className="w-full min-w-0 bg-transparent font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none"
              placeholder="Qual o seu próximo grande objetivo?"
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <div className="flex items-center gap-space-xs shrink-0 ml-space-xs">
              {onOpenWeeklyPlanner && (
                <button
                  type="button"
                  onClick={onOpenWeeklyPlanner}
                  title="Cronogramar a semana com IA"
                  aria-label="Cronogramar Semana"
                  className="flex items-center gap-1 px-space-sm py-space-xs rounded-lg bg-surface-container-high hover:bg-secondary-container hover:text-secondary text-on-surface-variant font-label-md text-label-sm transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">calendar_month</span>
                  <span className="hidden xl:inline">Semana</span>
                </button>
              )}
              {onOpenManualModal && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenManualModal({
                      mode: 'create',
                      initialData: inputValue.trim() ? { title: inputValue.trim() } : null,
                    });
                    setInputValue('');
                  }}
                  title="Criar tarefa manualmente"
                  aria-label="Criar tarefa manualmente"
                  className="flex items-center gap-1 px-space-sm py-space-xs rounded-lg bg-surface-container-high hover:bg-surface-variant text-on-surface-variant hover:text-on-surface font-label-md text-label-sm transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">edit_note</span>
                  <span className="hidden lg:inline">Manual</span>
                </button>
              )}
              <button
                className="flex items-center gap-space-xs px-space-sm sm:px-space-md py-space-xs rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label-md text-label-md transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                type="button"
                onClick={handleCreateTask}
                disabled={!inputValue.trim()}
              >
                <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                <span className="hidden sm:inline">Desmembrar com IA</span>
                <span className="sm:hidden">IA</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation bar */}
      <div className="h-10 w-full px-gutter-mobile lg:px-gutter-desktop flex items-center justify-between bg-surface-container-lowest/60 backdrop-blur-md">
        <nav className="flex items-center gap-space-xs min-w-0">
          <div className="px-space-sm sm:px-space-md py-space-xxs rounded-md bg-surface-container-high text-on-surface font-medium text-body-sm truncate">
            {currentRouteName}
          </div>
        </nav>
        <div className="flex items-center gap-space-sm sm:gap-space-md font-label-sm text-label-sm text-outline shrink-0">
          <span>{activeTasksCount} ativas</span>
          <span className="w-1 h-1 rounded-full bg-outline-variant" />
          <span className="text-primary">
            {xpRemaining} XP p/ Lvl {level + 1}
          </span>
        </div>
      </div>
    </header>
  );
}
