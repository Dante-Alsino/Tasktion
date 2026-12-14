const VARIANT_STYLES = {
  success: {
    container: 'bg-surface-container-high border-primary/40 text-on-surface',
    icon: 'check_circle',
    iconClass: 'text-primary',
  },
  error: {
    container: 'bg-error-container border-error/40 text-on-error-container',
    icon: 'error',
    iconClass: 'text-error',
  },
  warning: {
    container: 'bg-surface-container-high border-secondary/40 text-on-surface',
    icon: 'warning',
    iconClass: 'text-secondary',
  },
  info: {
    container: 'bg-surface-container-high border-outline-variant text-on-surface',
    icon: 'info',
    iconClass: 'text-primary',
  },
};

export default function ToastContainer({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-space-sm pointer-events-none"
    >
      {toasts.map((item) => {
        const style = VARIANT_STYLES[item.variant] || VARIANT_STYLES.info;
        return (
          <div
            key={item.id}
            role={item.variant === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start justify-between gap-space-sm rounded-xl border p-space-md shadow-lg backdrop-blur-md transition-all ${style.container}`}
          >
            <div className="flex items-start gap-space-sm min-w-0">
              <span className={`material-symbols-outlined text-[20px] shrink-0 mt-0.5 ${style.iconClass}`}>
                {style.icon}
              </span>
              <div className="flex flex-col min-w-0">
                {item.title && (
                  <span className="font-headline-sm text-body-md font-medium">{item.title}</span>
                )}
                <span className="font-body-md text-body-sm break-words">{item.message}</span>
              </div>
            </div>

            <div className="flex items-center gap-space-xs shrink-0">
              {item.actionLabel && item.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    item.onAction();
                    onDismiss(item.id);
                  }}
                  className="px-space-sm py-space-xxs rounded-lg bg-primary text-on-primary font-label-md text-label-sm hover:opacity-90 transition-opacity"
                >
                  {item.actionLabel}
                </button>
              )}
              <button
                type="button"
                aria-label="Fechar notificação"
                onClick={() => onDismiss(item.id)}
                className="p-0.5 rounded-md opacity-70 hover:opacity-100 transition-opacity"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
