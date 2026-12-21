import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PDF_SETTINGS } from './settingsStorage';
import {
  clearEmbeddedFontCache,
  fixPdfFontCharacterCollections,
  registerEmbeddedPdfFonts,
} from './pdfFontEmbedding';

const createPdfTarget = () => ({
  addFileToVFS: vi.fn(),
  addFont: vi.fn(),
});

const successfulFetch = () =>
  vi.fn(async () => ({
    ok: true,
    arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
  }));

describe('embedded PDF fonts', () => {
  beforeEach(() => {
    clearEmbeddedFontCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('registers Inter and Liberation Mono TTF faces for default settings', async () => {
    const fetchMock = successfulFetch();
    vi.stubGlobal('fetch', fetchMock);

    const pdf = createPdfTarget();
    const fonts = await registerEmbeddedPdfFonts(pdf, DEFAULT_PDF_SETTINGS);

    // Default body/headings use bundled Inter, default code uses LiberationMono.
    expect(fonts.body).toBe('Inter');
    expect(fonts.headings).toBe('Inter');
    expect(fonts.code).toBe('LiberationMono');
    expect(fonts.unicode).toEqual({ body: true, headings: true, code: true });
    expect(fonts.embeddedFamilies.sort()).toEqual(['inter', 'liberation-mono']);

    expect(pdf.addFileToVFS).toHaveBeenCalledWith('Inter-Regular.ttf', 'AQID');
    expect(pdf.addFont).toHaveBeenCalledWith('Inter-Regular.ttf', 'Inter', 'normal');
    expect(pdf.addFont).toHaveBeenCalledWith('Inter-Bold.ttf', 'Inter', 'bold');
    expect(pdf.addFont).toHaveBeenCalledWith('Inter-Italic.ttf', 'Inter', 'italic');
    expect(pdf.addFont).toHaveBeenCalledWith('Inter-Bold.ttf', 'Inter', 'bolditalic');
    expect(pdf.addFont).toHaveBeenCalledWith(
      'LiberationMono-Regular.ttf',
      'LiberationMono',
      'normal'
    );
  });

  it('registers Liberation Sans TTF faces when System Sans is explicitly selected', async () => {
    const fetchMock = successfulFetch();
    vi.stubGlobal('fetch', fetchMock);

    const pdf = createPdfTarget();
    const fonts = await registerEmbeddedPdfFonts(pdf, {
      ...DEFAULT_PDF_SETTINGS,
      fonts: {
        ...DEFAULT_PDF_SETTINGS.fonts,
        body: 'system-ui, sans-serif',
        headings: 'system-ui, sans-serif',
      },
    });

    expect(fonts.body).toBe('LiberationSans');
    expect(fonts.headings).toBe('LiberationSans');
    expect(fonts.code).toBe('LiberationMono');
    expect(fonts.embeddedFamilies.sort()).toEqual(['liberation-mono', 'liberation-sans']);
    expect(pdf.addFileToVFS).toHaveBeenCalledWith('LiberationSans-Regular.ttf', 'AQID');
  });

  it('falls back to built-in jsPDF families when TTF files fail to load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const pdf = createPdfTarget();
    const fonts = await registerEmbeddedPdfFonts(pdf, DEFAULT_PDF_SETTINGS);

    expect(fonts.body).toBe('helvetica');
    expect(fonts.headings).toBe('helvetica');
    expect(fonts.code).toBe('courier');
    expect(fonts.unicode).toEqual({ body: false, headings: false, code: false });
    expect(fonts.embeddedFamilies).toEqual([]);
    expect(pdf.addFileToVFS).not.toHaveBeenCalled();
    expect(pdf.addFont).not.toHaveBeenCalled();
  });

  it('isolates per-family failures so other embedded fonts still load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('Mono')) {
          throw new Error('missing mono font');
        }
        return {
          ok: true,
          arrayBuffer: async () => new Uint8Array([1]).buffer,
        };
      })
    );
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const pdf = createPdfTarget();
    const fonts = await registerEmbeddedPdfFonts(pdf, DEFAULT_PDF_SETTINGS);

    expect(fonts.body).toBe('Inter');
    expect(fonts.headings).toBe('Inter');
    expect(fonts.code).toBe('courier');
    expect(fonts.unicode).toEqual({ body: true, headings: true, code: false });
  });

  it('registers the serif family when a serif body font is selected', async () => {
    vi.stubGlobal('fetch', successfulFetch());

    const pdf = createPdfTarget();
    const fonts = await registerEmbeddedPdfFonts(pdf, {
      ...DEFAULT_PDF_SETTINGS,
      fonts: {
        body: '"Merriweather", Georgia, serif',
        headings: 'Georgia, serif',
        code: '"Fira Code", monospace',
      },
    });

    expect(fonts.body).toBe('LiberationSerif');
    expect(fonts.headings).toBe('LiberationSerif');
    expect(fonts.code).toBe('LiberationMono');
  });

  it('embeds the real Inter TTF when Inter is selected', async () => {
    vi.stubGlobal('fetch', successfulFetch());

    const pdf = createPdfTarget();
    const fonts = await registerEmbeddedPdfFonts(pdf, {
      ...DEFAULT_PDF_SETTINGS,
      fonts: {
        body: '"Inter", system-ui, sans-serif',
        headings: '"Inter", system-ui, sans-serif',
        code: '"JetBrains Mono", monospace',
      },
    });

    expect(fonts.body).toBe('Inter');
    expect(fonts.headings).toBe('Inter');
    expect(fonts.unicode.body).toBe(true);
    expect(pdf.addFont).toHaveBeenCalledWith('Inter-Regular.ttf', 'Inter', 'normal');
    expect(pdf.addFont).toHaveBeenCalledWith('LiberationMono-Regular.ttf', 'LiberationMono', 'normal');
  });
});

describe('PDF font character collection post-processing', () => {
  const encode = (text: string) => new TextEncoder().encode(text);
  const decode = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes);

  it('rewrites jsPDF Identity-H CID ordering names to the standard Identity ordering', () => {
    const input = encode(
      '%PDF-1.7\n' +
        '/CIDSystemInfo << /Supplement 0 /Registry (Adobe) /Ordering (Identity-H) >>\n' +
        '/CIDSystemInfo << /Ordering (Identity-H) >>\n' +
        '/CIDSystemInfo << /Ordering (Adobe-Identity-H) >>\n'
    );

    const output = decode(fixPdfFontCharacterCollections(input));

    expect(output).not.toContain('Identity-H');
    expect(output.match(/\/Ordering \(Identity\)/g)).toHaveLength(3);
  });

  it('returns the original bytes when no Identity-H ordering is present', () => {
    const input = encode('%PDF-1.7\n/Ordering (Identity)\n');

    expect(fixPdfFontCharacterCollections(input)).toBe(input);
  });
});
