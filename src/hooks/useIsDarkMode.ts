import { useEffect, useState } from 'react';

const isDarkDocument = (): boolean =>
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

/**
 * Tracks the global `.dark` class so theme-dependent renderers (such as
 * Mermaid diagrams) can refresh when the user toggles light/dark mode.
 */
export function useIsDarkMode(): boolean {
  const [isDark, setIsDark] = useState(isDarkDocument);

  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;

    const observer = new MutationObserver(() => {
      setIsDark(isDarkDocument());
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => observer.disconnect();
  }, []);

  return isDark;
}
