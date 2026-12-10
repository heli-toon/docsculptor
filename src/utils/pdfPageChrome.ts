import { getPdfFontFamily } from '../constants/fonts';
import type { PdfSettings } from '../types';
import { resolvePdfTokens, sanitizePdfText } from './pdfTokens';

export interface PdfRenderTarget {
  internal: {
    pageSize: {
      getWidth(): number;
      getHeight(): number;
    };
  };
  getNumberOfPages(): number;
  setPage(page: number): unknown;
  insertPage(beforePage: number): unknown;
  setFont(fontName: string, fontStyle?: string): unknown;
  setFontSize(size: number): unknown;
  setTextColor(red: number, green: number, blue: number): unknown;
  setDrawColor(red: number, green: number, blue: number): unknown;
  setFillColor(red: number, green: number, blue: number): unknown;
  setLineWidth(width: number): unknown;
  line(x1: number, y1: number, x2: number, y2: number): unknown;
  rect(x: number, y: number, w: number, h: number, style?: string): unknown;
  getTextWidth(text: string): number;
  splitTextToSize(text: string, maxWidth: number): string[];
  text(text: string | string[], x: number, y: number): unknown;
}

export interface PdfCoverPageOptions {
  title: string;
  subtitle?: string;
  author?: string;
  date: string;
  settings: PdfSettings;
  /** Resolved jsPDF family names (embedded or built-in fallbacks). */
  fonts?: {
    body: string;
    headings: string;
  };
  /** Whether embedded Unicode fonts are active for cover page text. */
  unicode?: boolean;
}

export interface PdfRunningChromeOptions {
  title: string;
  date: string;
  settings: PdfSettings;
  /** Resolved jsPDF family name for running chrome text. */
  fonts?: {
    body: string;
  };
  /** Whether an embedded Unicode font is active for header/footer text. */
  unicode?: boolean;
}

function fitSingleLineText(pdf: PdfRenderTarget, text: string, maxWidth: number): string {
  if (maxWidth <= 0) return '';
  if (pdf.getTextWidth(text) <= maxWidth) return text;

  const ellipsis = '...';
  let candidate = text;
  while (candidate.length > 0 && pdf.getTextWidth(`${candidate}${ellipsis}`) > maxWidth) {
    candidate = candidate.slice(0, -1);
  }
  return candidate ? `${candidate.trimEnd()}${ellipsis}` : '';
}

function formatPageNumberText(
  page: number,
  totalPages: number,
  style: PdfSettings['pageNumberStyle']
): string {
  if (style === 'total') return `${page} / ${totalPages}`;
  if (style === 'accent') return `— ${page} —`;
  return `${page}`;
}

/**
 * Draws a styled cover page onto the currently active page of `pdf`.
 */
export function renderPdfCoverPage(
  pdf: PdfRenderTarget,
  { title, subtitle, author, date, settings, fonts, unicode = false }: PdfCoverPageOptions
): void {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const left = Math.max(settings.margins.left, 18);
  const right = Math.max(settings.margins.right, 18);
  const top = Math.max(settings.margins.top, 20);
  const bottom = Math.max(settings.margins.bottom, 20);
  const contentWidth = Math.max(40, pageWidth - left - right);

  const headingFont = fonts?.headings ?? getPdfFontFamily(settings.fonts.headings, 'helvetica');
  const bodyFont = fonts?.body ?? getPdfFontFamily(settings.fonts.body, 'helvetica');

  // Accent bar at top of cover page
  const accentY = top + Math.min(26, pageHeight * 0.09);
  const accentWidth = Math.min(44, contentWidth * 0.28);
  pdf.setFillColor(37, 99, 235);
  pdf.rect(left, accentY, accentWidth, 2.2, 'F');

  // Document title
  const safeTitle = sanitizePdfText(title, unicode) || 'Untitled Document';
  const titleSize = Math.min(Math.max(settings.fontSize.headings * 1.15, 24), 34);
  const titleLineHeight = titleSize * 0.42;
  let cursorY = accentY + 18;

  pdf.setFont(headingFont, 'bold');
  pdf.setFontSize(titleSize);
  pdf.setTextColor(17, 24, 39);

  const titleLines = pdf.splitTextToSize(safeTitle, contentWidth);
  const maxFooterReserve = 30;
  const maxContentY = pageHeight - bottom - maxFooterReserve;

  for (const line of titleLines) {
    if (cursorY > maxContentY) break;
    pdf.text(line, left, cursorY);
    cursorY += titleLineHeight;
  }

  // Optional subtitle
  const safeSubtitle = subtitle ? sanitizePdfText(subtitle, unicode) : '';
  if (safeSubtitle && cursorY < maxContentY - 6) {
    cursorY += 4;
    const subtitleSize = Math.min(Math.max(settings.fontSize.body * 1.05, 13), 18);
    const subtitleLineHeight = subtitleSize * 0.44;
    pdf.setFont(bodyFont, 'normal');
    pdf.setFontSize(subtitleSize);
    pdf.setTextColor(75, 85, 99);

    const subtitleLines = pdf.splitTextToSize(safeSubtitle, contentWidth);
    for (const line of subtitleLines) {
      if (cursorY > maxContentY) break;
      pdf.text(line, left, cursorY);
      cursorY += subtitleLineHeight;
    }
  }

  // Divider line
  const dividerY = Math.min(cursorY + 8, pageHeight - bottom - 22);
  pdf.setDrawColor(209, 213, 219);
  pdf.setLineWidth(0.4);
  pdf.line(left, dividerY, pageWidth - right, dividerY);

  // Author and date block near bottom of cover page
  const safeAuthor = author ? sanitizePdfText(author, unicode) : '';
  const safeDate = sanitizePdfText(date, unicode);
  const metadataY = Math.max(dividerY + 10, pageHeight - bottom - (safeAuthor ? 12 : 6));

  if (safeAuthor) {
    pdf.setFont(bodyFont, 'bold');
    pdf.setFontSize(11);
    pdf.setTextColor(31, 41, 55);
    pdf.text(fitSingleLineText(pdf, safeAuthor, contentWidth), left, metadataY);
  }

  if (safeDate) {
    pdf.setFont(bodyFont, 'normal');
    pdf.setFontSize(10);
    pdf.setTextColor(107, 114, 128);
    pdf.text(
      fitSingleLineText(pdf, safeDate, contentWidth),
      left,
      safeAuthor ? metadataY + 6 : metadataY
    );
  }

  // Reset text color for subsequent content rendering
  pdf.setTextColor(0, 0, 0);
}

/**
 * Renders running headers, running footers, and optional page numbers across content pages.
 * Page 1 is skipped when `settings.includeCoverPage` is enabled.
 */
export function renderPdfRunningChrome(
  pdf: PdfRenderTarget,
  { title, date, settings, fonts, unicode = false }: PdfRunningChromeOptions
): void {
  const hasHeader = settings.headerText.trim().length > 0;
  const hasFooter = settings.footerText.trim().length > 0;
  const hasPageNumbers = settings.includePageNumbers;

  if (!hasHeader && !hasFooter && !hasPageNumbers) {
    return;
  }

  const totalPdfPages = pdf.getNumberOfPages();
  const coverOffset = settings.includeCoverPage ? 1 : 0;
  const startPage = settings.includeCoverPage ? 2 : 1;
  const totalContentPages = Math.max(1, totalPdfPages - coverOffset);

  if (startPage > totalPdfPages) {
    return;
  }

  const bodyFont = fonts?.body ?? getPdfFontFamily(settings.fonts.body, 'helvetica');
  const pageNumberPosition = settings.pageNumberPosition ?? 'bottom-right';
  const pageNumberStyle = settings.pageNumberStyle ?? 'simple';

  for (let pdfPage = startPage; pdfPage <= totalPdfPages; pdfPage++) {
    pdf.setPage(pdfPage);

    const contentPage = pdfPage - coverOffset;
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const leftMargin = settings.margins.left;
    const rightMargin = settings.margins.right;
    const contentWidth = Math.max(20, pageWidth - leftMargin - rightMargin);

    const tokenContext = {
      title,
      page: contentPage,
      totalPages: totalContentPages,
      date,
    };

    const pageNumText = hasPageNumbers
      ? formatPageNumberText(contentPage, totalContentPages, pageNumberStyle)
      : '';

    pdf.setFont(bodyFont, 'normal');
    pdf.setFontSize(10);
    const pageNumWidth = pageNumText ? pdf.getTextWidth(pageNumText) : 0;

    const headerY = settings.margins.top >= 10
      ? settings.margins.top / 2 + 1
      : Math.max(5, settings.margins.top * 0.6);

    const footerY = settings.margins.bottom >= 10
      ? pageHeight - settings.margins.bottom / 2
      : pageHeight - Math.max(4, settings.margins.bottom * 0.5);

    // Render header text
    if (hasHeader) {
      const resolvedHeader = sanitizePdfText(resolvePdfTokens(settings.headerText, tokenContext), unicode);
      if (resolvedHeader) {
        pdf.setFont(bodyFont, 'normal');
        pdf.setFontSize(9.5);
        pdf.setTextColor(115, 115, 115);

        const maxHeaderWidth = hasPageNumbers && pageNumberPosition === 'top-right'
          ? Math.max(20, contentWidth - pageNumWidth - 6)
          : contentWidth;

        const fittedHeader = fitSingleLineText(pdf, resolvedHeader, maxHeaderWidth);
        if (fittedHeader) {
          pdf.text(fittedHeader, leftMargin, headerY);
        }

        if (settings.margins.top >= 14) {
          pdf.setDrawColor(229, 231, 235);
          pdf.setLineWidth(0.25);
          pdf.line(leftMargin, settings.margins.top - 3, pageWidth - rightMargin, settings.margins.top - 3);
        }
      }
    }

    // Render footer text
    let stackedBottomCenterFooter = false;
    if (hasFooter) {
      const resolvedFooter = sanitizePdfText(resolvePdfTokens(settings.footerText, tokenContext), unicode);
      if (resolvedFooter) {
        pdf.setFont(bodyFont, 'normal');
        pdf.setFontSize(9.5);
        pdf.setTextColor(115, 115, 115);

        let footerTextY = footerY;
        let maxFooterWidth = contentWidth;

        if (hasPageNumbers && pageNumberPosition === 'bottom-right') {
          maxFooterWidth = Math.max(20, contentWidth - pageNumWidth - 6);
        } else if (hasPageNumbers && pageNumberPosition === 'bottom-center') {
          if (settings.margins.bottom >= 14) {
            stackedBottomCenterFooter = true;
            footerTextY = pageHeight - settings.margins.bottom * 0.62;
          } else {
            maxFooterWidth = Math.max(20, (pageWidth - pageNumWidth) / 2 - leftMargin - 4);
          }
        }

        const fittedFooter = fitSingleLineText(pdf, resolvedFooter, maxFooterWidth);
        if (fittedFooter) {
          pdf.text(fittedFooter, leftMargin, footerTextY);
        }

        if (settings.margins.bottom >= 14) {
          pdf.setDrawColor(229, 231, 235);
          pdf.setLineWidth(0.25);
          pdf.line(
            leftMargin,
            pageHeight - settings.margins.bottom + 3,
            pageWidth - rightMargin,
            pageHeight - settings.margins.bottom + 3
          );
        }
      }
    }

    // Render page number
    if (hasPageNumbers && pageNumText) {
      pdf.setFont(bodyFont, 'normal');
      pdf.setFontSize(10);
      pdf.setTextColor(150, 150, 150);

      let px = pageWidth - rightMargin - pageNumWidth;
      let py = footerY;

      if (pageNumberPosition === 'bottom-center') {
        px = (pageWidth - pageNumWidth) / 2;
        py = stackedBottomCenterFooter ? pageHeight - settings.margins.bottom * 0.25 : footerY;
      } else if (pageNumberPosition === 'top-right') {
        px = pageWidth - rightMargin - pageNumWidth;
        py = headerY;
      }

      pdf.text(pageNumText, px, py);
    }
  }
}
