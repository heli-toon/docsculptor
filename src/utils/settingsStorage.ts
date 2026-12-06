import { DEFAULT_FONTS } from '../constants/fonts';
import type { PdfSettings } from '../types';

export const SETTINGS_STORAGE_KEY = 'docsculptor_settings_v1';

export const DEFAULT_PDF_SETTINGS: PdfSettings = {
  pageFormat: 'A4',
  orientation: 'portrait',
  exportMode: 'image',
  margins: { top: 20, right: 20, bottom: 20, left: 20 },
  fontSize: { body: 14, headings: 24, code: 12 },
  fonts: { ...DEFAULT_FONTS },
  includeTableOfContents: false,
  tocTitle: '',
  includeCoverPage: false,
  coverTitle: '',
  coverSubtitle: '',
  coverAuthor: '',
  includePageNumbers: false,
  headerText: '',
  footerText: '',
  pageNumberStyle: 'simple',
  pageNumberPosition: 'bottom-right',
};

const PAGE_FORMATS = new Set<PdfSettings['pageFormat']>(['A4', 'Letter', 'Legal']);
const ORIENTATIONS = new Set<PdfSettings['orientation']>(['portrait', 'landscape']);
const EXPORT_MODES = new Set<PdfSettings['exportMode']>(['image', 'text']);
const PAGE_NUMBER_STYLES = new Set<NonNullable<PdfSettings['pageNumberStyle']>>([
  'simple',
  'total',
  'accent',
]);
const PAGE_NUMBER_POSITIONS = new Set<NonNullable<PdfSettings['pageNumberPosition']>>([
  'bottom-right',
  'bottom-center',
  'top-right',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const pickFiniteNumber = (value: unknown, fallback: number, min: number, max: number): number => {
  if (typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max) {
    return value;
  }
  return fallback;
};

const pickNonEmptyString = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value.trim().length > 0 ? value : fallback;

const pickString = (value: unknown, fallback: string): string =>
  typeof value === 'string' ? value : fallback;

const pickBoolean = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

/**
 * Merges a potentially partial or outdated persisted object with DEFAULT_PDF_SETTINGS.
 */
export function mergePdfSettings(raw: unknown): PdfSettings {
  if (!isRecord(raw)) {
    return {
      ...DEFAULT_PDF_SETTINGS,
      margins: { ...DEFAULT_PDF_SETTINGS.margins },
      fontSize: { ...DEFAULT_PDF_SETTINGS.fontSize },
      fonts: { ...DEFAULT_PDF_SETTINGS.fonts },
    };
  }

  const rawMargins = isRecord(raw.margins) ? raw.margins : {};
  const rawFontSize = isRecord(raw.fontSize) ? raw.fontSize : {};
  const rawFonts = isRecord(raw.fonts) ? raw.fonts : {};

  return {
    pageFormat: PAGE_FORMATS.has(raw.pageFormat as PdfSettings['pageFormat'])
      ? (raw.pageFormat as PdfSettings['pageFormat'])
      : DEFAULT_PDF_SETTINGS.pageFormat,
    orientation: ORIENTATIONS.has(raw.orientation as PdfSettings['orientation'])
      ? (raw.orientation as PdfSettings['orientation'])
      : DEFAULT_PDF_SETTINGS.orientation,
    exportMode: EXPORT_MODES.has(raw.exportMode as PdfSettings['exportMode'])
      ? (raw.exportMode as PdfSettings['exportMode'])
      : DEFAULT_PDF_SETTINGS.exportMode,
    margins: {
      top: pickFiniteNumber(rawMargins.top, DEFAULT_PDF_SETTINGS.margins.top, 0, 50),
      right: pickFiniteNumber(rawMargins.right, DEFAULT_PDF_SETTINGS.margins.right, 0, 50),
      bottom: pickFiniteNumber(rawMargins.bottom, DEFAULT_PDF_SETTINGS.margins.bottom, 0, 50),
      left: pickFiniteNumber(rawMargins.left, DEFAULT_PDF_SETTINGS.margins.left, 0, 50),
    },
    fontSize: {
      body: pickFiniteNumber(rawFontSize.body, DEFAULT_PDF_SETTINGS.fontSize.body, 10, 24),
      headings: pickFiniteNumber(rawFontSize.headings, DEFAULT_PDF_SETTINGS.fontSize.headings, 16, 48),
      code: pickFiniteNumber(rawFontSize.code, DEFAULT_PDF_SETTINGS.fontSize.code, 8, 22),
    },
    fonts: {
      body: pickNonEmptyString(rawFonts.body, DEFAULT_PDF_SETTINGS.fonts.body),
      headings: pickNonEmptyString(rawFonts.headings, DEFAULT_PDF_SETTINGS.fonts.headings),
      code: pickNonEmptyString(rawFonts.code, DEFAULT_PDF_SETTINGS.fonts.code),
    },
    includeTableOfContents: pickBoolean(
      raw.includeTableOfContents,
      DEFAULT_PDF_SETTINGS.includeTableOfContents
    ),
    tocTitle: pickString(raw.tocTitle, DEFAULT_PDF_SETTINGS.tocTitle ?? ''),
    includeCoverPage: pickBoolean(raw.includeCoverPage, DEFAULT_PDF_SETTINGS.includeCoverPage),
    coverTitle: pickString(raw.coverTitle, DEFAULT_PDF_SETTINGS.coverTitle ?? ''),
    coverSubtitle: pickString(raw.coverSubtitle, DEFAULT_PDF_SETTINGS.coverSubtitle ?? ''),
    coverAuthor: pickString(raw.coverAuthor, DEFAULT_PDF_SETTINGS.coverAuthor ?? ''),
    includePageNumbers: pickBoolean(
      raw.includePageNumbers,
      DEFAULT_PDF_SETTINGS.includePageNumbers
    ),
    pageNumberStyle: PAGE_NUMBER_STYLES.has(
      raw.pageNumberStyle as NonNullable<PdfSettings['pageNumberStyle']>
    )
      ? (raw.pageNumberStyle as PdfSettings['pageNumberStyle'])
      : DEFAULT_PDF_SETTINGS.pageNumberStyle,
    pageNumberPosition: PAGE_NUMBER_POSITIONS.has(
      raw.pageNumberPosition as NonNullable<PdfSettings['pageNumberPosition']>
    )
      ? (raw.pageNumberPosition as PdfSettings['pageNumberPosition'])
      : DEFAULT_PDF_SETTINGS.pageNumberPosition,
    headerText: pickString(raw.headerText, DEFAULT_PDF_SETTINGS.headerText),
    footerText: pickString(raw.footerText, DEFAULT_PDF_SETTINGS.footerText),
  };
}

export function loadPdfSettings(): PdfSettings {
  if (typeof window === 'undefined') {
    return mergePdfSettings(null);
  }

  try {
    const saved = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!saved) {
      return mergePdfSettings(null);
    }
    return mergePdfSettings(JSON.parse(saved));
  } catch (error) {
    console.error('Failed to load saved settings:', error);
    return mergePdfSettings(null);
  }
}

export function savePdfSettings(settings: PdfSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.error('Failed to persist settings:', error);
  }
}

export function clearSavedPdfSettings(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
  } catch (error) {
    console.error('Failed to clear saved settings:', error);
  }
}
