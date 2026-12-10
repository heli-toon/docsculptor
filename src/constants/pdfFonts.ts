import type { JsPdfFontFamily } from './fonts';
import { getPdfFontFamily } from './fonts';
import interRegularUrl from '../assets/fonts/Inter-Regular.ttf?url';
import interBoldUrl from '../assets/fonts/Inter-Bold.ttf?url';
import interItalicUrl from '../assets/fonts/Inter-Italic.ttf?url';
import sansRegularUrl from '../assets/fonts/LiberationSans-Regular.ttf?url';
import sansBoldUrl from '../assets/fonts/LiberationSans-Bold.ttf?url';
import sansItalicUrl from '../assets/fonts/LiberationSans-Italic.ttf?url';
import serifRegularUrl from '../assets/fonts/LiberationSerif-Regular.ttf?url';
import serifBoldUrl from '../assets/fonts/LiberationSerif-Bold.ttf?url';
import serifItalicUrl from '../assets/fonts/LiberationSerif-Italic.ttf?url';
import monoRegularUrl from '../assets/fonts/LiberationMono-Regular.ttf?url';
import monoBoldUrl from '../assets/fonts/LiberationMono-Bold.ttf?url';
import monoItalicUrl from '../assets/fonts/LiberationMono-Italic.ttf?url';

/**
 * TTF font families bundled with the app and registered into jsPDF's virtual
 * file system on demand for Text PDF mode.
 *
 * The bundled Liberation families are metric-compatible with Arial, Times New
 * Roman, and Courier New, cover Latin-1/WGL4 Unicode ranges (accented letters,
 * em dashes, arrows, currency symbols), and are licensed under the SIL Open
 * Font License 1.1 (see `src/assets/fonts/LICENSE.txt`). Inter is bundled for
 * exact matching when the Inter font option is selected.
 */
export type EmbeddedFontFamilyId =
  | 'inter'
  | 'liberation-sans'
  | 'liberation-serif'
  | 'liberation-mono';
export type EmbeddedFontStyle = 'normal' | 'bold' | 'italic';

export interface EmbeddedFontFace {
  fileName: string;
  url: string;
}

export interface EmbeddedFontFamily {
  id: EmbeddedFontFamilyId;
  label: string;
  /** Family name registered with `pdf.addFont`. */
  jsPdfName: string;
  /** jsPDF built-in family used when the TTF file cannot be loaded. */
  builtinFallback: JsPdfFontFamily;
  faces: Record<EmbeddedFontStyle, EmbeddedFontFace>;
}

export const EMBEDDED_FONT_FAMILIES: Record<EmbeddedFontFamilyId, EmbeddedFontFamily> = {
  inter: {
    id: 'inter',
    label: 'Inter',
    jsPdfName: 'Inter',
    builtinFallback: 'helvetica',
    faces: {
      normal: { fileName: 'Inter-Regular.ttf', url: interRegularUrl },
      bold: { fileName: 'Inter-Bold.ttf', url: interBoldUrl },
      italic: { fileName: 'Inter-Italic.ttf', url: interItalicUrl },
    },
  },
  'liberation-sans': {
    id: 'liberation-sans',
    label: 'Liberation Sans',
    jsPdfName: 'LiberationSans',
    builtinFallback: 'helvetica',
    faces: {
      normal: { fileName: 'LiberationSans-Regular.ttf', url: sansRegularUrl },
      bold: { fileName: 'LiberationSans-Bold.ttf', url: sansBoldUrl },
      italic: { fileName: 'LiberationSans-Italic.ttf', url: sansItalicUrl },
    },
  },
  'liberation-serif': {
    id: 'liberation-serif',
    label: 'Liberation Serif',
    jsPdfName: 'LiberationSerif',
    builtinFallback: 'times',
    faces: {
      normal: { fileName: 'LiberationSerif-Regular.ttf', url: serifRegularUrl },
      bold: { fileName: 'LiberationSerif-Bold.ttf', url: serifBoldUrl },
      italic: { fileName: 'LiberationSerif-Italic.ttf', url: serifItalicUrl },
    },
  },
  'liberation-mono': {
    id: 'liberation-mono',
    label: 'Liberation Mono',
    jsPdfName: 'LiberationMono',
    builtinFallback: 'courier',
    faces: {
      normal: { fileName: 'LiberationMono-Regular.ttf', url: monoRegularUrl },
      bold: { fileName: 'LiberationMono-Bold.ttf', url: monoBoldUrl },
      italic: { fileName: 'LiberationMono-Italic.ttf', url: monoItalicUrl },
    },
  },
};

export const EMBEDDED_FONT_STYLES: readonly EmbeddedFontStyle[] = ['normal', 'bold', 'italic'];

/**
 * Every jsPDF standard family has a bundled Unicode-capable counterpart.
 */
export const PDF_FAMILY_TO_EMBEDDED: Record<JsPdfFontFamily, EmbeddedFontFamilyId> = {
  helvetica: 'liberation-sans',
  times: 'liberation-serif',
  courier: 'liberation-mono',
};

/**
 * Font stacks that have an exact bundled TTF counterpart. Anything else maps
 * to the metric-compatible Liberation family for its jsPDF category.
 */
export const EXACT_FONT_STACK_EMBEDDING: Record<string, EmbeddedFontFamilyId> = {
  '"Inter", system-ui, sans-serif': 'inter',
};

/**
 * Resolves a CSS font stack from the font registry (or a compatible custom
 * stack) to the embedded TTF family that should be registered for it.
 */
export function getEmbeddedFontFamilyId(fontStack: string): EmbeddedFontFamilyId {
  const exact = EXACT_FONT_STACK_EMBEDDING[fontStack];
  if (exact) return exact;

  return PDF_FAMILY_TO_EMBEDDED[getPdfFontFamily(fontStack)];
}
