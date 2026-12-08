import type { PdfSettings } from '../types';
import { mergePdfSettings } from '../utils/settingsStorage';

export interface PresetSettingsSnapshot {
  pageFormat: PdfSettings['pageFormat'];
  orientation: PdfSettings['orientation'];
  margins: PdfSettings['margins'];
  fontSize: PdfSettings['fontSize'];
  fonts: PdfSettings['fonts'];
  includeTableOfContents: boolean;
  tocTitle: string;
  includeCoverPage?: boolean;
  includePageNumbers: boolean;
  pageNumberStyle: NonNullable<PdfSettings['pageNumberStyle']>;
  pageNumberPosition: NonNullable<PdfSettings['pageNumberPosition']>;
  headerText?: string;
  footerText?: string;
}

export interface DocumentPreset {
  id: string;
  name: string;
  description: string;
  isBuiltIn: boolean;
  settings: PresetSettingsSnapshot;
}

export const BUILT_IN_PRESETS: readonly DocumentPreset[] = [
  {
    id: 'technical-spec',
    name: 'Technical Spec',
    description: 'Inter + JetBrains Mono, A4, TOC & total pages',
    isBuiltIn: true,
    settings: {
      pageFormat: 'A4',
      orientation: 'portrait',
      margins: { top: 20, right: 18, bottom: 20, left: 18 },
      fontSize: { body: 13, headings: 26, code: 11 },
      fonts: {
        body: '"Inter", system-ui, sans-serif',
        headings: '"Inter", system-ui, sans-serif',
        code: '"JetBrains Mono", monospace',
      },
      includeTableOfContents: true,
      tocTitle: 'Table of Contents',
      includePageNumbers: true,
      pageNumberStyle: 'total',
      pageNumberPosition: 'bottom-right',
    },
  },
  {
    id: 'academic-paper',
    name: 'Academic Paper',
    description: 'Times + Merriweather, Letter, 25 mm margins',
    isBuiltIn: true,
    settings: {
      pageFormat: 'Letter',
      orientation: 'portrait',
      margins: { top: 25, right: 25, bottom: 25, left: 25 },
      fontSize: { body: 12, headings: 22, code: 10 },
      fonts: {
        body: '"Times New Roman", Times, serif',
        headings: '"Merriweather", Georgia, serif',
        code: '"Source Code Pro", monospace',
      },
      includeTableOfContents: false,
      tocTitle: '',
      includePageNumbers: true,
      pageNumberStyle: 'simple',
      pageNumberPosition: 'bottom-center',
    },
  },
  {
    id: 'minimalist-brief',
    name: 'Minimalist Brief',
    description: 'Open Sans + Lora, spacious 24 mm margins',
    isBuiltIn: true,
    settings: {
      pageFormat: 'A4',
      orientation: 'portrait',
      margins: { top: 24, right: 24, bottom: 24, left: 24 },
      fontSize: { body: 14, headings: 28, code: 12 },
      fonts: {
        body: '"Open Sans", Arial, sans-serif',
        headings: '"Lora", Georgia, serif',
        code: '"Fira Code", monospace',
      },
      includeTableOfContents: false,
      tocTitle: '',
      includePageNumbers: false,
      pageNumberStyle: 'simple',
      pageNumberPosition: 'bottom-right',
    },
  },
  {
    id: 'resume',
    name: 'Resume',
    description: 'Roboto + Helvetica Neue, compact Letter layout',
    isBuiltIn: true,
    settings: {
      pageFormat: 'Letter',
      orientation: 'portrait',
      margins: { top: 12, right: 14, bottom: 12, left: 14 },
      fontSize: { body: 11, headings: 20, code: 10 },
      fonts: {
        body: '"Roboto", Arial, sans-serif',
        headings: '"Helvetica Neue", Helvetica, Arial, sans-serif',
        code: 'Monaco, monospace',
      },
      includeTableOfContents: false,
      tocTitle: '',
      includePageNumbers: false,
      pageNumberStyle: 'simple',
      pageNumberPosition: 'bottom-right',
    },
  },
] as const;

export function createSnapshotFromSettings(settings: PdfSettings): PresetSettingsSnapshot {
  return {
    pageFormat: settings.pageFormat,
    orientation: settings.orientation,
    margins: { ...settings.margins },
    fontSize: { ...settings.fontSize },
    fonts: { ...settings.fonts },
    includeTableOfContents: settings.includeTableOfContents,
    tocTitle: settings.tocTitle ?? '',
    includeCoverPage: settings.includeCoverPage,
    includePageNumbers: settings.includePageNumbers,
    pageNumberStyle: settings.pageNumberStyle ?? 'simple',
    pageNumberPosition: settings.pageNumberPosition ?? 'bottom-right',
    headerText: settings.headerText,
    footerText: settings.footerText,
  };
}

export function applyPresetToSettings(
  current: PdfSettings,
  preset: DocumentPreset
): PdfSettings {
  const { settings: p } = preset;
  return mergePdfSettings({
    ...current,
    pageFormat: p.pageFormat,
    orientation: p.orientation,
    margins: { ...p.margins },
    fontSize: { ...p.fontSize },
    fonts: { ...p.fonts },
    includeTableOfContents: p.includeTableOfContents,
    tocTitle: p.tocTitle,
    includeCoverPage: p.includeCoverPage ?? current.includeCoverPage,
    includePageNumbers: p.includePageNumbers,
    pageNumberStyle: p.pageNumberStyle,
    pageNumberPosition: p.pageNumberPosition,
    headerText: p.headerText ?? current.headerText,
    footerText: p.footerText ?? current.footerText,
  });
}

export function doesSettingsMatchPreset(
  settings: PdfSettings,
  preset: DocumentPreset
): boolean {
  const p = preset.settings;
  if (
    settings.pageFormat !== p.pageFormat ||
    settings.orientation !== p.orientation ||
    settings.margins.top !== p.margins.top ||
    settings.margins.right !== p.margins.right ||
    settings.margins.bottom !== p.margins.bottom ||
    settings.margins.left !== p.margins.left ||
    settings.fontSize.body !== p.fontSize.body ||
    settings.fontSize.headings !== p.fontSize.headings ||
    settings.fontSize.code !== p.fontSize.code ||
    settings.fonts.body !== p.fonts.body ||
    settings.fonts.headings !== p.fonts.headings ||
    settings.fonts.code !== p.fonts.code ||
    settings.includeTableOfContents !== p.includeTableOfContents ||
    (settings.tocTitle ?? '') !== p.tocTitle ||
    settings.includePageNumbers !== p.includePageNumbers ||
    (settings.pageNumberStyle ?? 'simple') !== p.pageNumberStyle ||
    (settings.pageNumberPosition ?? 'bottom-right') !== p.pageNumberPosition
  ) {
    return false;
  }

  if (p.includeCoverPage !== undefined && settings.includeCoverPage !== p.includeCoverPage) {
    return false;
  }
  if (p.headerText !== undefined && settings.headerText !== p.headerText) {
    return false;
  }
  if (p.footerText !== undefined && settings.footerText !== p.footerText) {
    return false;
  }

  return true;
}

export function findMatchingPresetId(
  settings: PdfSettings,
  presets: readonly DocumentPreset[]
): string | null {
  const match = presets.find((preset) => doesSettingsMatchPreset(settings, preset));
  return match?.id ?? null;
}
