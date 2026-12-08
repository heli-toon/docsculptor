import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PDF_SETTINGS } from '../utils/settingsStorage';

const { setMock, fromMock, saveMock, capturedState } = vi.hoisted(() => {
  const state: {
    element: HTMLElement | null;
    options: Record<string, unknown> | null;
  } = {
    element: null,
    options: null,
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
    };
    expect(pagebreakOption.before).toBe('.docsculptor-page-break');
    expect(pagebreakOption.mode).toContain('css');

    const breakEl = capturedState.element?.querySelector('.docsculptor-page-break') as HTMLElement | null;
    expect(breakEl).not.toBeNull();
    expect(breakEl?.style.pageBreakBefore).toBe('always');
    expect(breakEl?.style.height).toBe('0px');
  });
});
