import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import React from 'react';

export interface ToastMessage {
  id: string;
  text: string;
  variant?: 'success' | 'error' | 'info';
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const variant = toast.variant ?? 'success';
        const Icon =
          variant === 'error' ? AlertCircle : variant === 'info' ? Info : CheckCircle2;
        const iconColor =
          variant === 'error'
            ? 'text-red-500 dark:text-red-400'
            : variant === 'info'
              ? 'text-sky-600 dark:text-sky-400'
              : 'text-emerald-600 dark:text-emerald-400';

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-white dark:bg-win-darkCard border border-slate-200 dark:border-win-darkBorder shadow-lg text-xs font-medium text-slate-800 dark:text-slate-100 max-w-sm transition-all"
          >
            <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
