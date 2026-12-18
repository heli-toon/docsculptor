import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearEmbeddedFontCache } from '../utils/pdfFontEmbedding';
import { DEFAULT_PDF_SETTINGS } from '../utils/settingsStorage';

const {
  addPageMock,
  textMock,
  setPageMock,
  saveMock,
  setFontMock,
  setFontSizeMock,
  setTextColorMock,
  setDrawColorMock,
  setFillColorMock,
  setLineWidthMock,
  lineMock,
  rectMock,
  splitTextToSizeMock,
  getTextWidthMock,
  linkMock,
  addFileToVFSMock,
  addFontMock,
  pageCalls,
} = vi.hoisted(() => {
  const state = { currentPage: 1, totalPages: 1 };
  const calls: Array<{ page: number; text: string | string[]; x?: number; y?: number }> = [];

  return {
    addPageMock: vi.fn(() => {
      state.totalPages += 1;
      state.currentPage = state.totalPages;
    }),
    textMock: vi.fn((text: string | string[], x?: number, y?: number) => {
      calls.push({
        page: state.currentPage,
        text,
        x: typeof x === 'number' ? x : undefined,
        y: typeof y === 'number' ? y : undefined,
      });
    }),
    setPageMock: vi.fn((page: number) => {
      state.currentPage = page;
    }),
    saveMock: vi.fn(),
    setFontMock: vi.fn(),
    setFontSizeMock: vi.fn(),
    setTextColorMock: vi.fn(),
    setDrawColorMock: vi.fn(),
    setFillColorMock: vi.fn(),
    setLineWidthMock: vi.fn(),
    lineMock: vi.fn(),
    rectMock: vi.fn(),
    splitTextToSizeMock: vi.fn((text: string) => [text]),
    getTextWidthMock: vi.fn((text: string) => text.length * 2),
    linkMock: vi.fn(),
    addFileToVFSMock: vi.fn(),
    addFontMock: vi.fn(),
    pageCalls: { state, calls },
  };
});

vi.mock('jspdf', () => ({
  default: class MockJsPdf {
    internal = {
      pageSize: {
        getWidth: () => 210,
        getHeight: () => 297,
      },
    };
    addPage = addPageMock;
    getNumberOfPages = () => pageCalls.state.totalPages;
    setPage = setPageMock;
    insertPage = vi.fn();
    setFont = setFontMock;
    setFontSize = setFontSizeMock;
    setTextColor = setTextColorMock;
    setDrawColor = setDrawColorMock;
    setFillColor = setFillColorMock;
    setLineWidth = setLineWidthMock;
    line = lineMock;
    rect = rectMock;
    getTextWidth = getTextWidthMock;
    splitTextToSize = splitTextToSizeMock;
    text = textMock;
    link = linkMock;
    save = saveMock;
    addFileToVFS = addFileToVFSMock;
    addFont = addFontMock;
  },
}));

import { useTextPdfExport } from './useTextPdfExport';

beforeEach(() => {
  clearEmbeddedFontCache();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new Error('font fetch disabled in test');
    })
  );
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  splitTextToSizeMock.mockImplementation((text: string) => [text]);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useTextPdfExport manual page breaks', () => {
  it('starts a new PDF page when encountering a page-break marker between sections', async () => {
    pageCalls.state.currentPage = 1;
    pageCalls.state.totalPages = 1;
    pageCalls.calls.length = 0;
    addPageMock.mockClear();
    saveMock.mockClear();

    const { exportTextToPdf } = useTextPdfExport();

    await exportTextToPdf(
      '<h1>Section One</h1><p>First page body</p><div class="docsculptor-page-break" role="separator" aria-label="Page break"></div><h1>Section Two</h1><p>Second page body</p>',
      'sections',
      DEFAULT_PDF_SETTINGS
    );

    expect(addPageMock).toHaveBeenCalledTimes(1);
    expect(saveMock).toHaveBeenCalledWith('sections.pdf');

    const sectionOneCall = pageCalls.calls.find((c) =>
      Array.isArray(c.text) ? c.text.includes('Section One') : c.text === 'Section One'
    );
    const sectionTwoCall = pageCalls.calls.find((c) =>
      Array.isArray(c.text) ? c.text.includes('Section Two') : c.text === 'Section Two'
    );

    expect(sectionOneCall?.page).toBe(1);
    expect(sectionTwoCall?.page).toBe(2);
  });
});

describe('useTextPdfExport rich Markdown fallbacks', () => {
  beforeEach(() => {
    pageCalls.state.currentPage = 1;
    pageCalls.state.totalPages = 1;
    pageCalls.calls.length = 0;
    addPageMock.mockClear();
    textMock.mockClear();
    setPageMock.mockClear();
    saveMock.mockClear();
    setFontMock.mockClear();
    setFontSizeMock.mockClear();
    setTextColorMock.mockClear();
    setDrawColorMock.mockClear();
    setFillColorMock.mockClear();
    setLineWidthMock.mockClear();
    lineMock.mockClear();
    rectMock.mockClear();
    splitTextToSizeMock.mockClear();
    getTextWidthMock.mockClear();
    linkMock.mockClear();
  });

  const renderedText = (): string[] =>
    pageCalls.calls.flatMap((call) => (Array.isArray(call.text) ? call.text : [call.text]));

  it('renders a colored callout label followed by its body text', async () => {
    const { exportTextToPdf } = useTextPdfExport();

    await exportTextToPdf(
      '<blockquote class="docsculptor-callout docsculptor-callout-warning">' +
        '<p class="docsculptor-callout-title">Warning</p><p>Be careful.</p></blockquote>',
      'callout',
      DEFAULT_PDF_SETTINGS
    );

    expect(renderedText()).toContain('WARNING');
    expect(renderedText().join(' ')).toContain('Be careful.');
    expect(setTextColorMock).toHaveBeenCalledWith(217, 119, 6);
  });

  it('renders a clear math fallback notice instead of raw LaTeX for inline and display math', async () => {
    const { exportTextToPdf } = useTextPdfExport();

    await exportTextToPdf(
      '<p>Inline ' +
        '<span class="katex"><span class="katex-mathml"><math><semantics>' +
        '<annotation encoding="application/x-tex">x = \\frac{-b}{2a}</annotation>' +
        '</semantics></math></span><span class="katex-html">x = -b / 2a</span></span>' +
        ' equation.</p>' +
        '<div class="math-display"><span class="katex-display">' +
        '<span class="katex"><span class="katex-mathml"><math><semantics>' +
        '<annotation>\\begin{bmatrix} 1 &amp; 2 \\\\ 3 &amp; 4 \\end{bmatrix}</annotation>' +
        '</semantics></math></span></span></span></div>',
      'math-fallback',
      DEFAULT_PDF_SETTINGS
    );

    const text = renderedText().join('\n');
    expect(text).toContain('[Mathematical Equation - View in Image PDF mode]');
    expect(text).not.toContain('\\frac');
    expect(text).not.toContain('\\begin{bmatrix}');
    expect(text).not.toContain('x = \\frac{-b}{2a}');
  });

  it('renders a clear Mermaid fallback notice plus the diagram source', async () => {
    const { exportTextToPdf } = useTextPdfExport();

    await exportTextToPdf(
      '<pre><code class="hljs language-mermaid">graph TD; A--&gt;B</code></pre>',
      'diagram',
      DEFAULT_PDF_SETTINGS
    );

    const text = renderedText().join('\n');
    expect(text).toContain('Mermaid Diagram');
    expect(text).toContain('Rendered diagram available in Image PDF mode.');
    expect(text).toContain('graph TD; A-->B');
  });

  it('wraps long code lines to the code panel width instead of clipping them', async () => {
    const { exportTextToPdf } = useTextPdfExport();
    const longLine = `const value = "${'x'.repeat(60)}";`;
    let observedCodeWidth: number | undefined;

    splitTextToSizeMock.mockImplementation((text: string, maxWidth?: number) => {
      if (text === longLine) observedCodeWidth = maxWidth;
      return text.length > 20 ? (text.match(/.{1,20}/g) ?? [text]) : [text];
    });

    await exportTextToPdf(
      `<pre><code>${longLine}</code></pre>`,
      'wrap',
      DEFAULT_PDF_SETTINGS
    );

    // A4 width (210mm) minus 20mm side margins minus the 10mm code inset.
    expect(observedCodeWidth).toBe(160);

    const codeChunks = pageCalls.calls
      .flatMap((call) => (Array.isArray(call.text) ? call.text : [call.text]))
      .filter((line) => line.includes('x'));

    expect(codeChunks.length).toBeGreaterThan(1);
    expect(codeChunks.every((chunk) => chunk.length <= 20)).toBe(true);
    expect(codeChunks.join('')).toBe(longLine);
  });

  it('renders footnotes as a labeled section and strips return-arrow back-links', async () => {
    const { exportTextToPdf } = useTextPdfExport();

    await exportTextToPdf(
      '<p>Statement.<sup><a href="#user-content-fn-1">1</a></sup></p>' +
        '<section class="footnotes"><h2 class="sr-only">Footnotes</h2><ol>' +
        '<li id="user-content-fn-1"><p>Footnote detail. ' +
        '<a href="#user-content-fnref-1" class="data-footnote-backref">↩</a></p></li>' +
        '</ol></section>',
      'footnotes',
      DEFAULT_PDF_SETTINGS
    );

    const text = renderedText().join('\n');
    expect(text).toContain('Footnotes');
    expect(text).toContain('Footnote detail.');
    expect(text).not.toContain('↩');
  });

  it('repeats table headers on every continuation page and keeps rows intact', async () => {
    const { exportTextToPdf } = useTextPdfExport();
    const bodyRows = Array.from(
      { length: 60 },
      (_, index) => `<tr><td>Feature ${index + 1}</td><td>Value ${index + 1}</td></tr>`
    ).join('');

    await exportTextToPdf(
      `<table><thead><tr><th>Feature</th><th>Value</th></tr></thead><tbody>${bodyRows}</tbody></table>`,
      'long-table',
      DEFAULT_PDF_SETTINGS
    );

    const bodyCalls = pageCalls.calls.filter(
      (call) => typeof call.text === 'string' && /^Feature \d+$/.test(call.text)
    );
    const pagesWithBodyRows = Array.from(new Set(bodyCalls.map((call) => call.page)));

    expect(pagesWithBodyRows.length).toBeGreaterThan(1);
    expect(bodyCalls).toHaveLength(60);

    for (const page of pagesWithBodyRows) {
      const pageTexts = pageCalls.calls
        .filter((call) => call.page === page)
        .map((call) => call.text);
      expect(pageTexts).toContain('Feature');
      expect(pageTexts).toContain('Value');
    }
  });

  it('applies GFM column alignment and auto-sizes columns from content', async () => {
    const { exportTextToPdf } = useTextPdfExport();

    await exportTextToPdf(
      '<table><thead><tr>' +
        '<th align="left">Left</th><th align="center">Center</th><th align="right">Right</th>' +
        '</tr></thead><tbody><tr>' +
        '<td align="left">A</td><td align="center">B</td><td align="right">C</td>' +
        '</tr></tbody></table>',
      'aligned-table',
      DEFAULT_PDF_SETTINGS
    );

    const findCall = (text: string) =>
      pageCalls.calls.find((call) => call.text === text);

    const headerLeft = findCall('Left');
    const headerCenter = findCall('Center');
    const headerRight = findCall('Right');
    expect(headerLeft?.x).toBeDefined();
    expect(headerCenter?.x).toBeGreaterThan(headerLeft!.x!);
    expect(headerRight?.x).toBeGreaterThan(headerCenter!.x!);

    const cellLeft = findCall('A');
    const cellCenter = findCall('B');
    const cellRight = findCall('C');
    expect(cellCenter?.x).toBeGreaterThan(cellLeft!.x!);
    expect(cellRight?.x).toBeGreaterThan(cellCenter!.x!);
  });

  it('keeps long words intact by widening the content-heavy column', async () => {
    const { exportTextToPdf } = useTextPdfExport();
    const longWord = 'Implementation-dependent';
    let observedWidth: number | undefined;

    splitTextToSizeMock.mockImplementation((text: string, maxWidth?: number) => {
      if (text === longWord) observedWidth = maxWidth;
      return [text];
    });

    await exportTextToPdf(
      '<table><thead><tr>' +
        '<th>Feature</th><th>Standard Markdown</th><th>ChatGPT rendering</th>' +
        '</tr></thead><tbody><tr>' +
        `<td>${longWord}</td><td>Yes</td><td>Yes</td>` +
        '</tr></tbody></table>',
      'column-widths',
      DEFAULT_PDF_SETTINGS
    );

    const requiredWidth = getTextWidthMock(longWord);
    expect(observedWidth).toBeDefined();
    expect(observedWidth!).toBeGreaterThanOrEqual(requiredWidth);
  });
});

describe('useTextPdfExport embedded Unicode fonts', () => {
  const resetExportState = () => {
    pageCalls.state.currentPage = 1;
    pageCalls.state.totalPages = 1;
    pageCalls.calls.length = 0;
    addPageMock.mockClear();
    textMock.mockClear();
    setFontMock.mockClear();
    setFontSizeMock.mockClear();
    saveMock.mockClear();
    addFileToVFSMock.mockClear();
    addFontMock.mockClear();
  };

  it('embeds Liberation TTF fonts and preserves accents, em dashes, and arrows', async () => {
    resetExportState();
    clearEmbeddedFontCache();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
      }))
    );

    const { exportTextToPdf } = useTextPdfExport();

    await exportTextToPdf(
      '<h1>Café Résumé</h1><p>Naïve façade — 5 µm → done</p>',
      'unicode',
      DEFAULT_PDF_SETTINGS
    );

    const text = pageCalls.calls
      .flatMap((call) => (Array.isArray(call.text) ? call.text : [call.text]))
      .join('\n');

    expect(addFontMock).toHaveBeenCalledWith(
      'LiberationSans-Regular.ttf',
      'LiberationSans',
      'normal'
    );
    expect(setFontMock).toHaveBeenCalledWith('LiberationSans', 'normal');
    expect(text).toContain('Café Résumé');
    expect(text).toContain('Naïve façade — 5 µm → done');
    expect(text).not.toContain('->');
  });

  it('falls back to WinAnsi-safe text when the embedded font cannot load', async () => {
    resetExportState();
    clearEmbeddedFontCache();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );

    const { exportTextToPdf } = useTextPdfExport();

    await exportTextToPdf(
      '<p>Route → destination</p>',
      'fallback',
      DEFAULT_PDF_SETTINGS
    );

    const text = pageCalls.calls
      .flatMap((call) => (Array.isArray(call.text) ? call.text : [call.text]))
      .join('\n');

    expect(setFontMock).toHaveBeenCalledWith('helvetica', 'normal');
    expect(text).toContain('Route -> destination');
    expect(addFontMock).not.toHaveBeenCalled();
  });
});
