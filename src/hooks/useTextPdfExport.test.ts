import { describe, expect, it, vi } from 'vitest';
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
  pageCalls,
} = vi.hoisted(() => {
  const state = { currentPage: 1, totalPages: 1 };
  const calls: Array<{ page: number; text: string | string[] }> = [];

  return {
    addPageMock: vi.fn(() => {
      state.totalPages += 1;
      state.currentPage = state.totalPages;
    }),
    textMock: vi.fn((text: string | string[]) => {
      calls.push({ page: state.currentPage, text });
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
  },
}));

import { useTextPdfExport } from './useTextPdfExport';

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
