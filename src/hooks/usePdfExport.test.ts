import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PDF_SETTINGS } from '../utils/settingsStorage';

const { setMock, fromMock, saveMock, capturedState } = vi.hoisted(() => {
  const state: {
    element: HTMLElement | null;
    options: Record<string, unknown> | null;
    styleInjectedAtCapture: boolean;
    classNameAtCapture: string;
    styleTextAtCapture: string;
  } = {
    element: null,
    options: null,
    styleInjectedAtCapture: false,
    classNameAtCapture: '',
    styleTextAtCapture: '',
  };

  const save = vi.fn(async () => undefined);
  const set = vi.fn((options: Record<string, unknown>) => {
    state.options = options;
    return worker;
  });
  const toContainer = vi.fn(() => ({
    get: vi.fn((key: string) => {
      if (key === 'container' && state.element) {
        return {
          then: (cb: (container: HTMLElement) => void) => {
            cb(state.element!);
            return {
              toPdf: () => ({
                get: () => ({
                  then: (pdfCb: (pdf: unknown) => void) => {
                    pdfCb({
                      getNumberOfPages: () => 2,
                      setPage: vi.fn(),
                      insertPage: vi.fn(),
                      link: vi.fn(),
                      internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } },
                      setFont: vi.fn(),
                      setFontSize: vi.fn(),
                      setTextColor: vi.fn(),
                      setDrawColor: vi.fn(),
                      setFillColor: vi.fn(),
                      setLineWidth: vi.fn(),
                      line: vi.fn(),
                      rect: vi.fn(),
                      getTextWidth: () => 10,
                      splitTextToSize: (t: string) => [t],
                      text: vi.fn(),
                    });
                    return { save };
                  },
                }),
              }),
            };
          },
        };
      }
      return Promise.resolve();
    }),
  }));

  const worker = { set, toContainer, save };
  const from = vi.fn((el: HTMLElement) => {
    state.element = el;
    state.classNameAtCapture = el.className;
    const injectedStyle = document.head.querySelector<HTMLStyleElement>(
      'style[data-docsculptor-export-style]'
    );
    state.styleInjectedAtCapture = Boolean(injectedStyle);
    state.styleTextAtCapture = injectedStyle?.textContent ?? '';
    return worker;
  });

  return { setMock: set, fromMock: from, saveMock: save, capturedState: state };
});

vi.mock('html2pdf.js', () => ({
  default: () => ({
    from: fromMock,
  }),
}));

import { usePdfExport } from './usePdfExport';

describe('usePdfExport Image Mode page breaks', () => {
  it('configures html2pdf pagebreak selector and zero-height break styling for explicit page breaks', async () => {
    const { result } = renderHook(() => usePdfExport());

    await result.current.exportToPdf(
      '<h1>First</h1><div class="docsculptor-page-break" role="separator" aria-label="Page break"></div><h1>Second</h1>',
      'image-breaks',
      { ...DEFAULT_PDF_SETTINGS, exportMode: 'image' }
    );

    expect(setMock).toHaveBeenCalledTimes(1);
    expect(saveMock).toHaveBeenCalledTimes(1);

    const pagebreakOption = capturedState.options?.pagebreak as {
      mode?: string[];
      before?: string;
      avoid?: string[];
    };
    expect(pagebreakOption.before).toBe('.docsculptor-page-break');
    expect(pagebreakOption.mode).toContain('css');
    expect(pagebreakOption.mode).not.toContain('avoid-all');
    expect(pagebreakOption.avoid).toEqual(
      expect.arrayContaining([
        'pre',
        'blockquote',
        '.docsculptor-callout',
        '.docsculptor-mermaid',
        'img',
        'tr',
      ])
    );

    const breakEl = capturedState.element?.querySelector('.docsculptor-page-break') as HTMLElement | null;
    expect(breakEl).not.toBeNull();
    expect(breakEl?.style.pageBreakBefore).toBe('always');
    expect(breakEl?.style.height).toBe('0px');
  });

  it('applies inline callout and footnote styles so exported images match the preview', async () => {
    const { result } = renderHook(() => usePdfExport());

    await result.current.exportToPdf(
      '<blockquote class="docsculptor-callout docsculptor-callout-warning">' +
        '<p class="docsculptor-callout-title">Warning</p><p>Be careful.</p></blockquote>' +
        '<section class="footnotes"><h2 class="sr-only">Footnotes</h2><ol>' +
        '<li id="user-content-fn-1"><p>Footnote detail.</p></li></ol></section>',
      'rich-content',
      { ...DEFAULT_PDF_SETTINGS, exportMode: 'image' }
    );

    const callout = capturedState.element?.querySelector('.docsculptor-callout') as HTMLElement | null;
    expect(callout).not.toBeNull();
    expect(callout?.style.borderLeft).toContain('4px');
    expect(callout?.style.padding).toBe('0.85em 1.1em');
    expect(callout?.style.pageBreakInside).toBe('avoid');

    const title = callout?.querySelector('.docsculptor-callout-title') as HTMLElement | null;
    expect(title?.style.textTransform).toBe('uppercase');
    expect(title?.style.color).not.toBe('');

    const footnotes = capturedState.element?.querySelector('.footnotes') as HTMLElement | null;
    expect(footnotes?.style.borderTop).toContain('1px');
    const footnoteHeading = footnotes?.querySelector('h2') as HTMLElement | null;
    expect(footnoteHeading?.style.display).toBe('block');
  });

  it('exports with the preview stylesheet, heading hierarchy, list markers, and code panels', async () => {
    const { result } = renderHook(() => usePdfExport());

    await result.current.exportToPdf(
      '<h1>One</h1><h2>Two</h2><h3>Three</h3><h4>Four</h4><h5>Five</h5><h6>Six</h6>' +
        '<ul><li>Parent<ul><li>Child</li></ul></li></ul>' +
        '<ol start="3"><li>Three</li><li>Four</li></ol>' +
        '<blockquote><p>Quote</p></blockquote>' +
        '<p><a href="https://example.com">Link</a> <code>inline()</code></p>' +
        '<pre><code class="hljs">const x = 1;</code></pre>' +
        '<ul class="contains-task-list"><li class="task-list-item">' +
        '<input type="checkbox" checked disabled> Done</li></ul>',
      'styled-export',
      { ...DEFAULT_PDF_SETTINGS, exportMode: 'image' }
    );

    const element = capturedState.element!;
    expect(capturedState.classNameAtCapture).toContain('preview-content');
    expect(capturedState.styleInjectedAtCapture).toBe(true);
    expect(capturedState.styleTextAtCapture).toContain('.preview-content h4 {');
    expect(capturedState.styleTextAtCapture).toContain('list-style: disc outside;');
    expect(capturedState.styleTextAtCapture).toContain('text-align: center;');
    expect(capturedState.styleTextAtCapture).toContain('white-space: pre-wrap !important;');
    expect(capturedState.styleTextAtCapture).toContain('::-webkit-scrollbar');
    expect(capturedState.styleTextAtCapture).not.toContain('.dark .preview-content');
    expect(document.head.querySelector('style[data-docsculptor-export-style]')).toBeNull();

    // The export root must never exceed the printable page width, otherwise
    // html2canvas captures horizontal overflow and scrollbar artifacts.
    expect(capturedState.element?.style.width).toBe('100%');
    expect(capturedState.element?.style.maxWidth).toBe('100%');
    expect(capturedState.element?.style.boxSizing).toBe('border-box');
    expect(capturedState.element?.style.overflow).toBe('hidden');
    expect(capturedState.element?.style.overflowX).toBe('hidden');

    const headingSizes = Array.from(
      element.querySelectorAll('h1, h2, h3, h4, h5, h6')
    ).map((heading) => (heading as HTMLElement).style.fontSize);
    expect(headingSizes).toEqual(['24px', '21.12px', '18.72px', '16.8px', '15.12px', '14px']);
    expect((element.querySelector('h1') as HTMLElement).style.borderBottom).toContain('1px');

    const heading = element.querySelector('h2') as HTMLElement;
    expect(heading.style.breakAfter).toBe('avoid');
    expect(heading.style.pageBreakAfter).toBe('avoid');
    expect(heading.style.breakInside).toBe('avoid');
    const paragraph = element.querySelector('p') as HTMLElement;
    expect(paragraph.style.orphans).toBe('2');
    expect(paragraph.style.widows).toBe('2');

    const markers = Array.from(
      element.querySelectorAll('.docsculptor-export-list-marker')
    ).map((marker) => marker.textContent);
    expect(markers).toEqual(['•', '◦', '3.', '4.']);

    const checkbox = element.querySelector('.docsculptor-export-checkbox');
    expect(checkbox?.textContent).toBe('✓');
    expect(element.querySelector('.task-list-item input')).toBeNull();

    const quote = element.querySelector('blockquote') as HTMLElement;
    expect(quote.style.borderLeft).toContain('4px');
    expect(quote.style.backgroundColor).not.toBe('');

    const anchor = element.querySelector('a') as HTMLElement;
    expect(anchor.style.textDecoration).toContain('underline');

    const inlineCode = element.querySelector('p code') as HTMLElement;
    expect(inlineCode.style.backgroundColor).not.toBe('');

    const pre = element.querySelector('pre') as HTMLElement;
    expect(pre.style.borderRadius).toBe('0.75rem');
    expect(pre.style.backgroundColor).not.toBe('');
    expect(pre.style.whiteSpace).toBe('pre-wrap');
    expect(pre.style.overflowWrap).toBe('anywhere');
    expect(pre.style.boxSizing).toBe('border-box');
    expect(pre.style.overflow).toBe('hidden');
  });

  it('keeps KaTeX math markup and display styling in the image export element', async () => {
    const { result } = renderHook(() => usePdfExport());

    await result.current.exportToPdf(
      '<div class="math-display"><span class="katex-display"><span class="katex">' +
        '<span class="katex-html"><span class="mord">x</span></span></span></span></div>' +
        '<p>Inline <span class="katex"><span class="katex-html">E = mc^2</span></span></p>',
      'math-export',
      { ...DEFAULT_PDF_SETTINGS, exportMode: 'image' }
    );

    const element = capturedState.element!;
    const display = element.querySelector('.katex-display') as HTMLElement | null;
    expect(display).not.toBeNull();
    expect(display?.style.display).toBe('block');
    expect(display?.style.textAlign).toBe('center');
    expect(element.querySelector('.katex')).not.toBeNull();
    expect(capturedState.styleTextAtCapture).toContain('.preview-content .katex-display');
  });

  it('exports tables with GFM alignment, row-safe breaks, and repeating header groups', async () => {
    const { result } = renderHook(() => usePdfExport());

    await result.current.exportToPdf(
      '<table><thead><tr><th align="center">Center</th><th align="right">Right</th></tr></thead>' +
        '<tbody><tr><td align="center">B</td><td align="right">C</td></tr></tbody></table>',
      'table-export',
      { ...DEFAULT_PDF_SETTINGS, exportMode: 'image' }
    );

    const element = capturedState.element!;
    const table = element.querySelector('table') as HTMLElement;
    expect(table.style.pageBreakInside).toBe('auto');
    expect(table.style.breakInside).toBe('auto');

    const head = element.querySelector('thead') as HTMLElement;
    expect(head.style.display).toBe('table-header-group');

    const rows = Array.from(element.querySelectorAll('tr')) as HTMLElement[];
    rows.forEach((row) => {
      expect(row.style.pageBreakInside).toBe('avoid');
      expect(row.style.breakInside).toBe('avoid');
    });

    expect(
      Array.from(element.querySelectorAll('th')).map((cell) => (cell as HTMLElement).style.textAlign)
    ).toEqual(['center', 'right']);
    expect(
      Array.from(element.querySelectorAll('td')).map((cell) => (cell as HTMLElement).style.textAlign)
    ).toEqual(['center', 'right']);
  });

  it('loads concrete Inter font faces before capture and preserves heading hierarchy vs body and code', async () => {
    const loadCalls: string[] = [];
    let resolvedReady = false;
    const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts');

    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: {
        load: vi.fn(async (fontSpec: string) => {
          loadCalls.push(fontSpec);
          return [];
        }),
        get ready() {
          resolvedReady = true;
          return Promise.resolve(document.fonts);
        },
      },
    });

    try {
      const { result } = renderHook(() => usePdfExport());

      await result.current.exportToPdf(
        '<h1>H1</h1><h2>H2</h2><h3>H3</h3><h4>H4</h4><h5>H5</h5><h6>H6</h6>' +
          '<p>Body copy with <em>italic</em> and <code>inlineCode()</code></p>',
        'default-font-hierarchy',
        { ...DEFAULT_PDF_SETTINGS, exportMode: 'image' }
      );

      expect(resolvedReady).toBe(true);
      expect(loadCalls).toEqual(
        expect.arrayContaining([
          `400 ${DEFAULT_PDF_SETTINGS.fontSize.body}px "Inter"`,
          `italic 400 ${DEFAULT_PDF_SETTINGS.fontSize.body}px "Inter"`,
          `700 ${DEFAULT_PDF_SETTINGS.fontSize.body}px "Inter"`,
          `600 ${DEFAULT_PDF_SETTINGS.fontSize.headings}px "Inter"`,
          `700 ${DEFAULT_PDF_SETTINGS.fontSize.headings}px "Inter"`,
          `400 ${DEFAULT_PDF_SETTINGS.fontSize.code}px "Monaco"`,
        ])
      );

      const element = capturedState.element!;
      expect(element.style.fontFamily).toContain('Inter');

      const headingSizes = [1, 2, 3, 4, 5, 6].map((level) => {
        const heading = element.querySelector(`h${level}`) as HTMLElement;
        expect(heading.style.fontFamily).toContain('Inter');
        return parseFloat(heading.style.fontSize);
      });

      for (let i = 0; i < headingSizes.length - 1; i++) {
        expect(headingSizes[i]).toBeGreaterThanOrEqual(headingSizes[i + 1]);
      }
      expect(headingSizes[0]).toBeGreaterThan(DEFAULT_PDF_SETTINGS.fontSize.body);

      const code = element.querySelector('code') as HTMLElement;
      expect(code.style.fontFamily).toContain('Monaco');
    } finally {
      if (originalFonts) {
        Object.defineProperty(document, 'fonts', originalFonts);
      } else {
        delete (document as { fonts?: unknown }).fonts;
      }
    }
  });
});
