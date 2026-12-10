import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PDF_SETTINGS } from './settingsStorage';
import {
  clearEmbeddedFontCache,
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

  it('registers Liberation TTF faces and resolves Unicode-capable family names', async () => {
    const fetchMock = successfulFetch();
    vi.stubGlobal('fetch', fetchMock);

    const pdf = createPdfTarget();
    const fonts = await registerEmbeddedPdfFonts(pdf, DEFAULT_PDF_SETTINGS);

    // Default body/headings are sans-serif, default code is monospace.
    expect(fonts.body).toBe('LiberationSans');
    expect(fonts.headings).toBe('LiberationSans');
    expect(fonts.code).toBe('LiberationMono');
    expect(fonts.unicode).toEqual({ body: true, headings: true, code: true });
    expect(fonts.embeddedFamilies.sort()).toEqual(['liberation-mono', 'liberation-sans']);

    expect(pdf.addFileToVFS).toHaveBeenCalledWith('LiberationSans-Regular.ttf', 'AQID');
    expect(pdf.addFont).toHaveBeenCalledWith(
      'LiberationSans-Regular.ttf',
      'LiberationSans',
      'normal'
    );
    expect(pdf.addFont).toHaveBeenCalledWith(
      'LiberationSans-Bold.ttf',
      'LiberationSans',
      'bold'
    );
    expect(pdf.addFont).toHaveBeenCalledWith(
      'LiberationSans-Italic.ttf',
      'LiberationSans',
      'italic'
    );
    expect(pdf.addFont).toHaveBeenCalledWith(
      'LiberationMono-Regular.ttf',
      'LiberationMono',
      'normal'
    );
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

    expect(fonts.body).toBe('LiberationSans');
    expect(fonts.headings).toBe('LiberationSans');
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
