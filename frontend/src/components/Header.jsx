import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export default function Header({ userStats, activeTasksCount, onAddTask }) {
  const [inputValue, setInputValue] = useState('');
  const [isDarkMode, setIsDarkMode] = useState(true);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'light') {
      setIsDarkMode(false);
      document.documentElement.classList.remove('dark');
    } else {
      setIsDarkMode(true);
      document.documentElement.classList.add('dark');
    }
  }, []);

  const toggleTheme = () => {
    if (isDarkMode) {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
      setIsDarkMode(false);
    } else {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      setIsDarkMode(true);
    }
  };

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

  const location = useLocation();
  const routeNames = {
    '/': 'Quadro Kanban',
    '/foco': 'Foco de IA',
    '/progresso': 'Progresso & XP',
    '/configuracoes': 'Configurações'
  };
  const currentRouteName = routeNames[location.pathname] || 'Dashboard';

  return (
    <header className="fixed top-0 left-sidebar-width right-0 z-30 bg-surface-container-lowest/80 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
      <div className="h-space-3xl w-full px-gutter-desktop flex items-center justify-between gap-space-lg">
        <div className="flex items-center gap-space-md shrink-0">
          <img alt="Aura Task Logo" className="h-8 w-auto object-contain" src="https://lh3.googleusercontent.com/aida/AEtjO1V--ZejcrlqVa9iTJ3e7cCz0zoSYTE9Ze1ocj5AL3PAcmv49ooijJ9jdMozAGgkJanJbvk9Hi6EOTvDl7l4vm8CW6lhI0KfDWdGqhECa0y3oUenCGXPxE5d5gZ1mtMaGnIAYPShp-5vDqAZfGefVKqBocr2bNtQ5oZNX0oSAs7e7HOGQMsn4hiqc2xHn08gbTXiAdMMW5WE5txY_XiyiZI_arpSAPG8syRVGF8eP0P3rn6KA9ubbYUUatA" />
          <span className="font-headline-sm text-headline-sm text-on-surface tracking-tight">Aura Tasks</span>
        </div>
        
        <div className="flex-1 max-w-2xl mx-auto">
          <div className="relative flex items-center w-full rounded-xl bg-surface-container-low px-space-md py-space-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] focus-within:ring-1 focus-within:ring-primary/50 transition-shadow">
            <span className="material-symbols-outlined text-outline text-[20px] mr-space-sm">search</span>
            <input 
              className="w-full bg-transparent font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none" 
              placeholder="Qual o seu próximo grande objetivo?" 
              type="text" 
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <div className="flex items-center gap-space-xs shrink-0">
              <button 
                className="flex items-center gap-space-xs px-space-md py-space-xs rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label-md text-label-md transition-all shadow-[0_0_16px_-4px_rgba(124,58,237,0.4)] disabled:opacity-50 disabled:cursor-not-allowed" 
                type="button"
                onClick={handleCreateTask}
                disabled={!inputValue.trim()}
              >
                <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                <span className="hidden md:inline">Desmembrar com IA</span>
                <span className="font-code-sm text-code-sm opacity-75 hidden lg:inline">↵</span>
              </button>
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-space-md shrink-0">
          <button onClick={toggleTheme} className="p-space-xs rounded-full text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors" type="button" title="Alternar Tema">
            <span className="material-symbols-outlined text-[20px]">{isDarkMode ? 'light_mode' : 'dark_mode'}</span>
          </button>
          <div className="flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-surface-container-low">
            <span className="material-symbols-outlined text-primary text-[16px]">military_tech</span>
            <span className="font-label-md text-label-md text-primary">Lvl {userStats.level} • {userStats.xp} XP</span>
          </div>
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-on-primary text-[18px]">person</span>
          </div>
        </div>
      </div>
      
      <div className="h-11 w-full px-gutter-desktop flex items-center justify-between bg-surface-container-lowest/60 backdrop-blur-md">
        <nav className="flex items-center gap-space-xs">
          <div className="px-space-md py-space-xxs rounded-md bg-surface-container-high text-on-surface font-medium">
            {currentRouteName}
          </div>
        </nav>
        <div className="flex items-center gap-space-md font-label-sm text-label-sm text-outline">
          <span>{activeTasksCount} ativas</span>
          <span className="w-1 h-1 rounded-full bg-outline-variant"></span>
          <span className="text-primary">{userStats.requiredXp - userStats.xp} XP restantes p/ Lvl {userStats.level + 1}</span>
        </div>
      </div>
    </header>
  );
}
