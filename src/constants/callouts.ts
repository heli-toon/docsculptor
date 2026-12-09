export type CalloutType = 'note' | 'tip' | 'important' | 'warning' | 'caution';

export interface CalloutStyle {
  label: string;
  accent: string;
  accentRgb: readonly [number, number, number];
  background: string;
  darkAccent: string;
  darkBackground: string;
  darkText: string;
}

/**
 * Shared palette for GitHub-style admonitions. Preview CSS and image-PDF
 * inline styling both read from this registry so light/dark output matches.
 */
export const CALLOUT_STYLES: Record<CalloutType, CalloutStyle> = {
  note: {
    label: 'Note',
    accent: '#2563eb',
    accentRgb: [37, 99, 235],
    background: '#eff6ff',
    darkAccent: '#60a5fa',
    darkBackground: '#172554',
    darkText: '#dbeafe',
  },
  tip: {
    label: 'Tip',
    accent: '#16a34a',
    accentRgb: [22, 163, 74],
    background: '#ecfdf5',
    darkAccent: '#4ade80',
    darkBackground: '#052e16',
    darkText: '#dcfce7',
  },
  important: {
    label: 'Important',
    accent: '#7c3aed',
    accentRgb: [124, 58, 237],
    background: '#f5f3ff',
    darkAccent: '#a78bfa',
    darkBackground: '#2e1065',
    darkText: '#ede9fe',
  },
  warning: {
    label: 'Warning',
    accent: '#d97706',
    accentRgb: [217, 119, 6],
    background: '#fffbeb',
    darkAccent: '#fbbf24',
    darkBackground: '#451a03',
    darkText: '#fef3c7',
  },
  caution: {
    label: 'Caution',
    accent: '#dc2626',
    accentRgb: [220, 38, 38],
    background: '#fef2f2',
    darkAccent: '#f87171',
    darkBackground: '#450a0a',
    darkText: '#fee2e2',
  },
};

export const CALLOUT_TYPES = Object.keys(CALLOUT_STYLES) as CalloutType[];

export function getCalloutType(className: string): CalloutType | null {
  return CALLOUT_TYPES.find((type) => className.includes(`docsculptor-callout-${type}`)) ?? null;
}
