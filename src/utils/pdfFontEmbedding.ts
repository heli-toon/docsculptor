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
    // There is no dedicated bold-italic TTF asset, so reuse the bold face.
    // Registering the style lets `<strong><em>` text render as bold instead of
    // falling back to an unrelated built-in font.
    const boldFace =
      faceData.find(({ style }) => style === 'bold') ?? faceData[0];
    if (boldFace) {
      pdf.addFont(family.faces[boldFace.style].fileName, family.jsPdfName, 'bolditalic');
    }
    return true;
  } catch (error) {
    console.warn(`Failed to register embedded font "${family.label}"; using fallback.`, error);
    return false;
  }
}

const CID_ORDERING_REPLACEMENTS: ReadonlyArray<readonly [string, string]> = [
  ['/Ordering (Identity-H)', '/Ordering (Identity)'],
  ['/Ordering (Adobe-Identity-H)', '/Ordering (Identity)'],
];

function asciiBytes(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index) & 0xff;
  }
  return bytes;
}

function replaceAsciiBytes(
  source: Uint8Array,
  pattern: Uint8Array,
  replacement: Uint8Array
): Uint8Array {
  if (pattern.length === 0 || source.length < pattern.length) return source;

  const chunks: Uint8Array[] = [];
  let searchFrom = 0;
  let matchStart = 0;
  let replaced = false;

  const isMatchAt = (offset: number): boolean => {
    for (let index = 0; index < pattern.length; index += 1) {
      if (source[offset + index] !== pattern[index]) return false;
    }
    return true;
  };

  while (searchFrom <= source.length - pattern.length) {
    if (!isMatchAt(searchFrom)) {
      searchFrom += 1;
      continue;
    }
    if (searchFrom > matchStart) {
      chunks.push(source.subarray(matchStart, searchFrom));
    }
    chunks.push(replacement);
    replaced = true;
    searchFrom += pattern.length;
    matchStart = searchFrom;
  }

  if (!replaced) return source;

  if (matchStart < source.length) {
    chunks.push(source.subarray(matchStart));
  }

  const totalLength = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

/**
 * jsPDF writes `/Ordering (Identity-H)` into embedded CID font descriptors,
 * which Poppler reports as the unknown character collection
 * `Adobe-Identity-H`. The PDF spec expects the ordering name `Identity` for
 * Identity-H encoded TrueType fonts, so rewrite that dictionary entry before
 * the document is saved.
 */
export function fixPdfFontCharacterCollections(pdfBytes: Uint8Array): Uint8Array {
  let result = pdfBytes;
  for (const [pattern, replacement] of CID_ORDERING_REPLACEMENTS) {
    result = replaceAsciiBytes(result, asciiBytes(pattern), asciiBytes(replacement));
  }
  return result;
}

/** Applies the CID ordering fix to a generated PDF blob. */
export async function fixPdfFontCollectionsBlob(blob: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const fixed = fixPdfFontCharacterCollections(bytes);
  if (fixed === bytes) return blob;
  return new Blob([fixed.buffer as ArrayBuffer], {
    type: blob.type || 'application/pdf',
  });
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
