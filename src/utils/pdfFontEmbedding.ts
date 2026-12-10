import {
  EMBEDDED_FONT_FAMILIES,
  EMBEDDED_FONT_STYLES,
  getEmbeddedFontFamilyId,
  type EmbeddedFontFamilyId,
} from '../constants/pdfFonts';
import type { PdfSettings } from '../types';

export interface EmbeddedPdfFontTarget {
  addFileToVFS(fileName: string, base64: string): unknown;
  addFont(fileName: string, familyName: string, style: string): unknown;
}

export interface ResolvedPdfFonts {
  /** Family names ready to pass to `pdf.setFont`. */
  body: string;
  headings: string;
  code: string;
  /** Whether the active font for each role supports Unicode text. */
  unicode: {
    body: boolean;
    headings: boolean;
    code: boolean;
  };
  /** Embedded families that loaded successfully. */
  embeddedFamilies: EmbeddedFontFamilyId[];
}

const fontDataCache = new Map<string, string>();

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';

  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
}

/**
 * Fetches a bundled TTF asset and converts it to the base64 string jsPDF
 * expects. Results are cached for the lifetime of the page so repeated exports
 * do not re-download font files.
 */
export async function loadFontBase64(url: string): Promise<string> {
  const cached = fontDataCache.get(url);
  if (cached) return cached;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load embedded font (${response.status}): ${url}`);
  }

  const base64 = arrayBufferToBase64(await response.arrayBuffer());
  fontDataCache.set(url, base64);
  return base64;
}

/** Clears the in-memory font cache (primarily for tests). */
export function clearEmbeddedFontCache(): void {
  fontDataCache.clear();
}

/**
 * Registers a single TTF family (regular, bold, italic) into jsPDF.
 *
 * If the regular face fails to load the family is considered unavailable and
 * the caller falls back to jsPDF's built-in standard font. Missing bold/italic
 * faces reuse the regular glyphs so text styling never requests a font that was
 * not registered.
 */
async function registerFontFamily(
  pdf: EmbeddedPdfFontTarget,
  familyId: EmbeddedFontFamilyId
): Promise<boolean> {
  const family = EMBEDDED_FONT_FAMILIES[familyId];

  let regularData: string;
  try {
    regularData = await loadFontBase64(family.faces.normal.url);
  } catch (error) {
    console.warn(`Embedded font "${family.label}" is unavailable; using fallback.`, error);
    return false;
  }

  const faceData = await Promise.all(
    EMBEDDED_FONT_STYLES.map(async (style) => {
      if (style === 'normal') return { style, data: regularData };
      try {
        return { style, data: await loadFontBase64(family.faces[style].url) };
      } catch {
        return { style, data: regularData };
      }
    })
  );

  try {
    for (const { style, data } of faceData) {
      const fileName = family.faces[style].fileName;
      pdf.addFileToVFS(fileName, data);
      pdf.addFont(fileName, family.jsPdfName, style);
    }
    return true;
  } catch (error) {
    console.warn(`Failed to register embedded font "${family.label}"; using fallback.`, error);
    return false;
  }
}

/**
 * Loads and registers the embedded TTF families required by `settings.fonts`
 * and resolves the jsPDF family name for each text role.
 *
 * Any failure silently falls back to the matching built-in jsPDF family
 * (`helvetica`, `times`, or `courier`) so exports never fail because a font
 * asset is missing.
 */
export async function registerEmbeddedPdfFonts(
  pdf: EmbeddedPdfFontTarget | null | undefined,
  settings: PdfSettings
): Promise<ResolvedPdfFonts> {
  const roleFamilies = {
    body: getEmbeddedFontFamilyId(settings.fonts.body),
    headings: getEmbeddedFontFamilyId(settings.fonts.headings),
    code: getEmbeddedFontFamilyId(settings.fonts.code),
  } as const;

  const requested = Array.from(new Set(Object.values(roleFamilies)));
  const embedded = new Set<EmbeddedFontFamilyId>();

  const canEmbed =
    pdf &&
    typeof pdf.addFileToVFS === 'function' &&
    typeof pdf.addFont === 'function' &&
    typeof fetch === 'function';

  if (canEmbed) {
    const results = await Promise.all(
      requested.map(async (familyId) => ({
        familyId,
        registered: await registerFontFamily(pdf, familyId),
      }))
    );

    for (const { familyId, registered } of results) {
      if (registered) embedded.add(familyId);
    }
  }

  const resolve = (familyId: EmbeddedFontFamilyId): string =>
    embedded.has(familyId)
      ? EMBEDDED_FONT_FAMILIES[familyId].jsPdfName
      : EMBEDDED_FONT_FAMILIES[familyId].builtinFallback;

  return {
    body: resolve(roleFamilies.body),
    headings: resolve(roleFamilies.headings),
    code: resolve(roleFamilies.code),
    unicode: {
      body: embedded.has(roleFamilies.body),
      headings: embedded.has(roleFamilies.headings),
      code: embedded.has(roleFamilies.code),
    },
    embeddedFamilies: Array.from(embedded),
  };
}
