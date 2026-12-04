import React from 'react';
import type { ToastItem, ToastVariant } from '../hooks/useToast';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const VARIANT_STYLES: Record<
  ToastVariant,
  {
    icon: string;
    iconClass: string;
    borderClass: string;
  }
> = {
  success: {
    icon: 'bi-check-circle-fill',
    iconClass: 'text-green-600 dark:text-green-400',
    borderClass: 'border-green-200 dark:border-green-800/80',
  },
  info: {
    icon: 'bi-info-circle-fill',
    iconClass: 'text-blue-600 dark:text-blue-400',
    borderClass: 'border-blue-200 dark:border-blue-800/80',
  },
  error: {
    icon: 'bi-exclamation-triangle-fill',
    iconClass: 'text-red-600 dark:text-red-400',
    borderClass: 'border-red-200 dark:border-red-800/80',
  },
};

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      data-print-hide
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] sm:w-96 pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = VARIANT_STYLES[toast.variant];
        const isError = toast.variant === 'error';

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            aria-live={isError ? 'assertive' : 'polite'}
            className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl border ${style.borderClass} bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-lg animate-toast-in`}
          >
            <i className={`bi ${style.icon} ${style.iconClass} text-base mt-0.5 shrink-0`} aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium leading-snug text-gray-900 dark:text-gray-100">
                {toast.title}
              </p>
              {toast.description && (
                <p className="mt-0.5 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 -m-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 shrink-0"
            >
              <i className="bi bi-x-lg text-xs" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
