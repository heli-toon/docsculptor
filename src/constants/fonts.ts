export type FontCategory = 'sans-serif' | 'serif' | 'monospace';
export type JsPdfFontFamily = 'helvetica' | 'times' | 'courier';

export interface FontOption {
  id: string;
  label: string;
  value: string;
  category: FontCategory;
  pdfFamily: JsPdfFontFamily;
}

/**
 * Curated sans-serif and serif font stacks shared between Body and Heading selectors.
 */
export const PROSE_FONT_OPTIONS: readonly FontOption[] = [
  // Sans-Serif
  {
    id: 'system-sans',
    label: 'System Sans',
    value: 'system-ui, sans-serif',
    category: 'sans-serif',
    pdfFamily: 'helvetica',
  },
  {
    id: 'arial',
    label: 'Arial',
    value: 'Arial, Helvetica, sans-serif',
    category: 'sans-serif',
    pdfFamily: 'helvetica',
  },
  {
    id: 'inter',
    label: 'Inter',
    value: '"Inter", system-ui, sans-serif',
    category: 'sans-serif',
    pdfFamily: 'helvetica',
  },
  {
    id: 'roboto',
    label: 'Roboto',
    value: '"Roboto", Arial, sans-serif',
    category: 'sans-serif',
    pdfFamily: 'helvetica',
  },
  {
    id: 'open-sans',
    label: 'Open Sans',
    value: '"Open Sans", Arial, sans-serif',
    category: 'sans-serif',
    pdfFamily: 'helvetica',
  },
  {
    id: 'verdana',
    label: 'Verdana / Tahoma',
    value: 'Verdana, Tahoma, Geneva, sans-serif',
    category: 'sans-serif',
    pdfFamily: 'helvetica',
  },
  {
    id: 'helvetica-neue',
    label: 'Helvetica Neue',
    value: '"Helvetica Neue", Helvetica, Arial, sans-serif',
    category: 'sans-serif',
    pdfFamily: 'helvetica',
  },

  // Serif
  {
    id: 'georgia',
    label: 'Georgia',
    value: 'Georgia, serif',
    category: 'serif',
    pdfFamily: 'times',
  },
  {
    id: 'times',
    label: 'Times New Roman',
    value: '"Times New Roman", Times, serif',
    category: 'serif',
    pdfFamily: 'times',
  },
  {
    id: 'merriweather',
    label: 'Merriweather',
    value: '"Merriweather", Georgia, serif',
    category: 'serif',
    pdfFamily: 'times',
  },
  {
    id: 'lora',
    label: 'Lora',
    value: '"Lora", Georgia, serif',
    category: 'serif',
    pdfFamily: 'times',
  },
  {
    id: 'eb-garamond',
    label: 'EB Garamond',
    value: '"EB Garamond", Garamond, Georgia, serif',
    category: 'serif',
    pdfFamily: 'times',
  },
] as const;

export const BODY_FONT_OPTIONS = PROSE_FONT_OPTIONS;
export const HEADING_FONT_OPTIONS = PROSE_FONT_OPTIONS;

/**
 * Curated monospace font stacks for code blocks and inline code.
 */
export const CODE_FONT_OPTIONS: readonly FontOption[] = [
  {
    id: 'monaco',
    label: 'Monaco',
    value: 'Monaco, monospace',
    category: 'monospace',
    pdfFamily: 'courier',
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    value: '"JetBrains Mono", monospace',
    category: 'monospace',
    pdfFamily: 'courier',
  },
  {
    id: 'fira-code',
    label: 'Fira Code',
    value: '"Fira Code", monospace',
    category: 'monospace',
    pdfFamily: 'courier',
  },
  {
    id: 'source-code-pro',
    label: 'Source Code Pro',
    value: '"Source Code Pro", monospace',
    category: 'monospace',
    pdfFamily: 'courier',
  },
  {
    id: 'courier-new',
    label: 'Courier New',
    value: '"Courier New", Courier, monospace',
    category: 'monospace',
    pdfFamily: 'courier',
  },
] as const;

const DEFAULT_PROSE_FONT =
  PROSE_FONT_OPTIONS.find((option) => option.id === 'inter') ?? PROSE_FONT_OPTIONS[0];

export const DEFAULT_FONTS = {
  body: DEFAULT_PROSE_FONT.value,
  headings: DEFAULT_PROSE_FONT.value,
  code: CODE_FONT_OPTIONS[0].value,
} as const;

const ALL_FONT_OPTIONS: readonly FontOption[] = [
  ...PROSE_FONT_OPTIONS,
  ...CODE_FONT_OPTIONS,
];

/**
 * Maps a CSS font-family stack to one of jsPDF's built-in standard fonts.
 */
export function getPdfFontFamily(
  fontStack: string,
  fallback: JsPdfFontFamily = 'helvetica'
): JsPdfFontFamily {
  const matched = ALL_FONT_OPTIONS.find((option) => option.value === fontStack);
  if (matched) {
    return matched.pdfFamily;
  }

  const normalized = fontStack.toLowerCase();
  if (
    normalized.includes('monospace') ||
    normalized.includes('courier') ||
    normalized.includes('monaco') ||
    normalized.includes('jetbrains') ||
    normalized.includes('fira')
  ) {
    return 'courier';
  }

  if (/\bserif\b/.test(normalized) && !normalized.includes('sans-serif')) {
    return 'times';
  }

  if (normalized.includes('sans-serif') || normalized.includes('arial') || normalized.includes('helvetica')) {
    return 'helvetica';
  }

  return fallback;
}
