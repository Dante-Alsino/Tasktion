import { useEffect } from 'react';

export default function LevelUpCelebration({
  isOpen,
  newLevel,
  badges = [],
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Level Up"
      data-testid="level-up-celebration"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-mobile bg-black/70 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-3xl bg-surface-container-low border border-primary/50 p-space-xl text-center shadow-2xl relative overflow-hidden">
        <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-64 h-64 bg-primary/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative flex flex-col items-center">
          <div className="w-20 h-20 rounded-3xl bg-primary-container text-on-primary-container flex items-center justify-center mb-space-md shadow-lg animate-bounce">
            <span className="material-symbols-outlined text-[42px]">military_tech</span>
          </div>

          <span className="px-space-md py-space-xxs rounded-full bg-primary-container/30 text-primary font-label-sm text-label-sm uppercase tracking-widest mb-space-sm">
            Level Up Desbloqueado
          </span>

          <h2 className="font-display-sm text-display-sm text-on-surface mb-space-xs">
            Nível {newLevel} Alcançado!
          </h2>
          <p className="font-body-md text-body-md text-outline mb-space-lg">
            Sua consistência está pagando dividendos. Continue avançando um passo de cada vez.
          </p>

          {badges && badges.length > 0 && (
            <div className="w-full mb-space-lg flex flex-col gap-space-xs text-left">
              <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
                Novas Conquistas
              </span>
              {badges.map((badge) => (
                <div
                  key={badge.code}
                  className="flex items-center gap-space-sm p-space-sm rounded-xl bg-surface-container border border-primary/30"
                >
                  <span className="material-symbols-outlined text-primary text-[22px]">
                    {badge.icon || 'workspace_premium'}
                  </span>
                  <div className="min-w-0">
                    <p className="font-headline-sm text-body-md text-on-surface">{badge.title}</p>
                    <p className="font-body-sm text-body-sm text-outline">{badge.description}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-space-sm px-space-lg rounded-xl bg-primary text-on-primary font-label-md text-label-md hover:opacity-90 transition-opacity shadow-md"
          >
            Continuar Focado
          </button>
        </div>
      </div>
    </div>
  );
}
