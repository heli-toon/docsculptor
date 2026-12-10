import jsPDF from 'jspdf';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PDF_SETTINGS } from './settingsStorage';
import { renderPdfCoverPage, renderPdfRunningChrome } from './pdfPageChrome';
import type { PdfSettings } from '../types';

const createSettings = (overrides?: Partial<PdfSettings>): PdfSettings => ({
  ...DEFAULT_PDF_SETTINGS,
  margins: { ...DEFAULT_PDF_SETTINGS.margins },
  fontSize: { ...DEFAULT_PDF_SETTINGS.fontSize },
  fonts: { ...DEFAULT_PDF_SETTINGS.fonts },
  ...overrides,
});

describe('pdfPageChrome', () => {
  it('renders cover page title, subtitle, author, and date on page 1', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const textSpy = vi.spyOn(pdf, 'text');

    renderPdfCoverPage(pdf, {
      title: 'Quarterly Architecture Review',
      subtitle: 'Platform Reliability Roadmap',
      author: 'Engineering Team',
      date: 'Dec 6, 2026',
      settings: createSettings({ includeCoverPage: true }),
    });

    const renderedTexts = textSpy.mock.calls.flatMap((call) =>
      Array.isArray(call[0]) ? call[0] : [call[0]]
    );

    expect(renderedTexts).toContain('Quarterly Architecture Review');
    expect(renderedTexts).toContain('Platform Reliability Roadmap');
    expect(renderedTexts).toContain('Engineering Team');
    expect(renderedTexts).toContain('Dec 6, 2026');
  });

  it('suppresses headers, footers, and page numbers on cover page and numbers content pages 1..N', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    // Page 1 = Cover Page, Page 2 & Page 3 = Content Pages
    pdf.addPage();
    pdf.addPage();

    const setPageSpy = vi.spyOn(pdf, 'setPage');
    const textSpy = vi.spyOn(pdf, 'text');

    renderPdfRunningChrome(pdf, {
      title: 'System Design',
      date: 'Dec 6, 2026',
      settings: createSettings({
        includeCoverPage: true,
        includePageNumbers: true,
        pageNumberStyle: 'total',
        pageNumberPosition: 'bottom-right',
        headerText: '{{title}}',
        footerText: 'Page {{page}} of {{totalPages}}',
      }),
    });

    // Cover page (1) must never be touched by running chrome
    expect(setPageSpy).not.toHaveBeenCalledWith(1);
    expect(setPageSpy).toHaveBeenCalledWith(2);
    expect(setPageSpy).toHaveBeenCalledWith(3);

    const renderedCalls = textSpy.mock.calls.map((call) => ({
      text: String(call[0]),
      x: call[1] as number,
      y: call[2] as number,
    }));

    expect(renderedCalls.map((c) => c.text)).toEqual([
      'System Design',
      'Page 1 of 2',
      '1 / 2',
      'System Design',
      'Page 2 of 2',
      '2 / 2',
    ]);

    // Footer text on left must not collide horizontally with bottom-right page number
    const footerPage1 = renderedCalls[1];
    const pageNumPage1 = renderedCalls[2];
    expect(footerPage1.x).toBeLessThan(pageNumPage1.x);
    expect(footerPage1.y).toBe(pageNumPage1.y);
  });

  it('stacks footer text above centered bottom page numbers to prevent overlap', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const textSpy = vi.spyOn(pdf, 'text');

    renderPdfRunningChrome(pdf, {
      title: 'Brief',
      date: 'Dec 6, 2026',
      settings: createSettings({
        includeCoverPage: false,
        includePageNumbers: true,
        pageNumberStyle: 'simple',
        pageNumberPosition: 'bottom-center',
        footerText: 'Confidential — {{date}}',
      }),
    });

    const renderedCalls = textSpy.mock.calls.map((call) => ({
      text: String(call[0]),
      x: call[1] as number,
      y: call[2] as number,
    }));

    const footerCall = renderedCalls.find((c) => c.text === 'Confidential — Dec 6, 2026');
    const pageNumCall = renderedCalls.find((c) => c.text === '1');

    expect(footerCall).toBeDefined();
    expect(pageNumCall).toBeDefined();
    expect(footerCall!.y).toBeLessThan(pageNumCall!.y);
  });

  it('uses resolved embedded fonts and preserves Unicode on the cover page', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const textSpy = vi.spyOn(pdf, 'text');
    const setFontSpy = vi.spyOn(pdf, 'setFont');

    renderPdfCoverPage(pdf, {
      title: 'Café Résumé — v2',
      subtitle: 'Naïve façade → shipped',
      author: 'Zoë Müller',
      date: 'Dec 6, 2026',
      settings: createSettings({ includeCoverPage: true }),
      fonts: { body: 'Inter', headings: 'Inter' },
      unicode: true,
    });

    const renderedTexts = textSpy.mock.calls.flatMap((call) =>
      Array.isArray(call[0]) ? call[0] : [call[0]]
    );

    expect(setFontSpy).toHaveBeenCalledWith('Inter', 'bold');
    expect(setFontSpy).toHaveBeenCalledWith('Inter', 'normal');
    expect(renderedTexts).toContain('Café Résumé — v2');
    expect(renderedTexts).toContain('Naïve façade → shipped');
    expect(renderedTexts).toContain('Zoë Müller');
  });

  it('uses the resolved embedded font and preserves Unicode in running chrome', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const textSpy = vi.spyOn(pdf, 'text');
    const setFontSpy = vi.spyOn(pdf, 'setFont');

    renderPdfRunningChrome(pdf, {
      title: 'Café — Résumé',
      date: 'Dec 6, 2026',
      settings: createSettings({
        includeCoverPage: false,
        includePageNumbers: false,
        headerText: '{{title}} → final',
        footerText: '',
      }),
      fonts: { body: 'Inter' },
      unicode: true,
    });

    const renderedTexts = textSpy.mock.calls.map((call) => String(call[0]));

    expect(setFontSpy).toHaveBeenCalledWith('Inter', 'normal');
    expect(renderedTexts).toContain('Café — Résumé → final');
  });
});
