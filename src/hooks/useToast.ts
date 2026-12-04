import { useCallback, useEffect, useRef, useState } from 'react';

export type ToastVariant = 'success' | 'info' | 'error';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
  duration: number;
}

export interface ShowToastOptions {
  variant?: ToastVariant;
  title: string;
  description?: string;
  duration?: number;
}

const DEFAULT_DURATION_MS = 4000;
const ERROR_DURATION_MS = 6000;
const MAX_VISIBLE_TOASTS = 4;

export function useToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());
  const counterRef = useRef(0);

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    ({ variant = 'info', title, description, duration }: ShowToastOptions) => {
      const id = `toast-${++counterRef.current}-${Date.now()}`;
      const resolvedDuration =
        duration ?? (variant === 'error' ? ERROR_DURATION_MS : DEFAULT_DURATION_MS);

      setToasts((prev) => {
        const next = [...prev, { id, variant, title, description, duration: resolvedDuration }];
        if (next.length > MAX_VISIBLE_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
          evicted.forEach((item) => {
            const timer = timersRef.current.get(item.id);
            if (timer !== undefined) {
              window.clearTimeout(timer);
              timersRef.current.delete(item.id);
            }
          });
          return next.slice(-MAX_VISIBLE_TOASTS);
        }
        return next;
      });

      if (resolvedDuration > 0 && typeof window !== 'undefined') {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, resolvedDuration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return {
    toasts,
    showToast,
    dismissToast,
  };
}
