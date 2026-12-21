import { useState } from 'react';
import html2pdf from 'html2pdf.js';
import { useTextPdfExport } from './useTextPdfExport';
import { getPageDimensionsMm, MM_TO_PX } from '../constants/pageDimensions';
import { CALLOUT_STYLES, getCalloutType } from '../constants/callouts';
import type { PdfSettings } from '../types';
import { downloadBlob } from '../utils/download';
import { PAGE_BREAK_CLASS } from '../utils/pageBreak';
import { formatPdfDate, resolveDocumentTitle } from '../utils/pdfTokens';
import { renderPdfCoverPage, renderPdfRunningChrome } from '../utils/pdfPageChrome';
import { renderMermaidInHtml } from '../utils/mermaid';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { paginateTablesForImageExport } from '../utils/imageTablePagination';
import {
  applyImageExportPagination,
  IMAGE_EXPORT_AVOID_SELECTORS,
} from '../utils/imagePagination';
import { buildImageExportStyles } from '../styles/previewContentStyles';
import {
  applyImageExportListStyles,
  applyImageExportTableStyles,
  applyImageExportTypography,
} from '../utils/imageExportStyling';

const GENERIC_FONT_FAMILIES = new Set([
  'sans-serif',
  'serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'ui-rounded',
]);

const resolveConcreteFontTarget = (fontStack: string): string => {
  const first = fontStack.split(',')[0]?.trim() ?? '';
  const unquoted = first.replace(/^["']|["']$/g, '').trim();
  if (!unquoted || GENERIC_FONT_FAMILIES.has(unquoted.toLowerCase())) {
    return fontStack;
  }
  return `"${unquoted}"`;
};

const ensureFontsLoaded = async (settings: PdfSettings): Promise<void> => {
  if (typeof document === 'undefined' || !('fonts' in document) || !document.fonts) return;

  const bodyTarget = resolveConcreteFontTarget(settings.fonts.body);
  const headingsTarget = resolveConcreteFontTarget(settings.fonts.headings);
  const codeTarget = resolveConcreteFontTarget(settings.fonts.code);

  if (typeof document.fonts.load === 'function') {
    await Promise.allSettled([
      document.fonts.load(`400 ${settings.fontSize.body}px ${bodyTarget}`),
      document.fonts.load(`italic 400 ${settings.fontSize.body}px ${bodyTarget}`),
      document.fonts.load(`700 ${settings.fontSize.body}px ${bodyTarget}`),
      document.fonts.load(`600 ${settings.fontSize.headings}px ${headingsTarget}`),
      document.fonts.load(`700 ${settings.fontSize.headings}px ${headingsTarget}`),
      document.fonts.load(`400 ${settings.fontSize.code}px ${codeTarget}`),
    ]);
  }
  if (document.fonts.ready) {
    await document.fonts.ready;
  }
};

export const usePdfExport = () => {
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const { exportTextToPdf, exportTextToPdfBlob } = useTextPdfExport();

  const exportImageToPdf = async (
    htmlContent: string,
    fileName: string,
    settings: PdfSettings,
    output: 'save' | 'blob',
    onProgress: (percent: number) => void
  ): Promise<Blob | void> => {
    const sanitizedContent = sanitizeHtml(htmlContent);
    const { width: pageWidth, height: pageHeight } = getPageDimensionsMm(
      settings.pageFormat,
      settings.orientation
    );
    const innerWidth = pageWidth - settings.margins.left - settings.margins.right;
    const innerHeight = pageHeight - settings.margins.top - settings.margins.bottom;
    const pageHeightPx = Math.floor(innerHeight * MM_TO_PX);
    const innerWidthPx = innerWidth * MM_TO_PX;
    onProgress(15);
    const renderedContent = await renderMermaidInHtml(sanitizedContent, {
      dark: false,
      fontFamily: settings.fonts.body,
    });

    // Share the preview stylesheet with the export so both render identically.
    const exportStyles = document.createElement('style');
    exportStyles.setAttribute('data-docsculptor-export-style', 'true');
    exportStyles.textContent = buildImageExportStyles(settings);
    document.head.appendChild(exportStyles);

    const element = document.createElement('div');
    element.className = 'preview-content';
    element.innerHTML = renderedContent;
    element.style.fontFamily = settings.fonts.body;
    element.style.fontSize = `${settings.fontSize.body}px`;
    element.style.lineHeight = '1.6';
    element.style.color = '#1f2937';
    // html2pdf clones this element into a container that is exactly one
    // printable page wide; constrain it so nothing bleeds past the page edge.
    element.style.width = '100%';
    element.style.maxWidth = '100%';
    element.style.boxSizing = 'border-box';
    element.style.wordWrap = 'break-word';
    element.style.overflow = 'hidden';
    element.style.overflowX = 'hidden';
    element.style.setProperty('scrollbar-width', 'none');
    element.style.setProperty('-ms-overflow-style', 'none');

    applyImageExportTypography(element, settings);

    // Add extra margin for horizontal rules
    const hrElements = element.querySelectorAll('hr');
    hrElements.forEach((hr) => {
      (hr as HTMLElement).style.marginTop = '2em';
      (hr as HTMLElement).style.marginBottom = '2em';
      (hr as HTMLElement).style.borderTop = '2px solid #d1d5db';
      (hr as HTMLElement).style.breakInside = 'avoid';
      (hr as HTMLElement).style.pageBreakInside = 'avoid';
    });

    // Style explicit page-break markers so html2pdf starts a fresh page cleanly
    const pageBreakElements = element.querySelectorAll(`.${PAGE_BREAK_CLASS}`);
    pageBreakElements.forEach((pb) => {
      const htmlEl = pb as HTMLElement;
      htmlEl.style.display = 'block';
      htmlEl.style.height = '0';
      htmlEl.style.margin = '0';
      htmlEl.style.padding = '0';
      htmlEl.style.border = 'none';
      htmlEl.style.pageBreakBefore = 'always';
      htmlEl.style.breakBefore = 'page';
    });

    // Tables may break between rows; rows stay intact and alignment follows
    // the GFM `align` markers.
    applyImageExportTableStyles(element);

    // Style KaTeX math elements
    const katexDisplayElements = element.querySelectorAll('.katex-display');
    katexDisplayElements.forEach((math) => {
      (math as HTMLElement).style.margin = '1.5em 0';
      (math as HTMLElement).style.overflow = 'visible';
      (math as HTMLElement).style.textAlign = 'center';
      (math as HTMLElement).style.display = 'block';
      (math as HTMLElement).style.width = '100%';
    });

    const katexElements = element.querySelectorAll('.katex');
    katexElements.forEach((math) => {
      (math as HTMLElement).style.fontSize = 'inherit';
      (math as HTMLElement).style.whiteSpace = 'normal';
      (math as HTMLElement).style.wordBreak = 'normal';
    });
    
    // Ensure katex-html containers don't have scrollbars
    const katexHtmlElements = element.querySelectorAll('.katex-html');
    katexHtmlElements.forEach((katexHtml) => {
      (katexHtml as HTMLElement).style.overflow = 'visible';
      (katexHtml as HTMLElement).style.display = 'inline-block';
    });

    // Fix fraction line positioning
    const fracLines = element.querySelectorAll('.katex .frac-line');
    fracLines.forEach((line) => {
      (line as HTMLElement).style.borderBottomWidth = '0.04em';
      (line as HTMLElement).style.margin = '0.1em 0';
    });

    // Fix fraction container alignment
    const mfracs = element.querySelectorAll('.katex .mfrac');
    mfracs.forEach((frac) => {
      (frac as HTMLElement).style.verticalAlign = 'middle';
    });

    // Center align fraction numerator and denominator
    const mfracSpans = element.querySelectorAll('.katex .mfrac > span');
    mfracSpans.forEach((span) => {
      (span as HTMLElement).style.textAlign = 'center';
    });

    // Style GitHub-style callouts with their matching accent palette
    const callouts = element.querySelectorAll<HTMLElement>('.docsculptor-callout');
    callouts.forEach((callout) => {
      const type = getCalloutType(callout.className) ?? 'note';
      const palette = CALLOUT_STYLES[type];
      callout.style.margin = '1.5em 0';
      callout.style.padding = '0.85em 1.1em';
      callout.style.borderLeft = `4px solid ${palette.accent}`;
      callout.style.borderRadius = '0 6px 6px 0';
      callout.style.backgroundColor = palette.background;
      callout.style.fontStyle = 'normal';
      callout.style.breakInside = 'avoid';
      callout.style.pageBreakInside = 'avoid';

      const title = callout.querySelector<HTMLElement>('.docsculptor-callout-title');
      if (title) {
        title.style.margin = '0 0 0.45em';
        title.style.fontFamily = settings.fonts.headings;
        title.style.fontSize = `${Math.max(10, settings.fontSize.body * 0.82)}px`;
        title.style.fontWeight = '700';
        title.style.letterSpacing = '0.06em';
        title.style.lineHeight = '1.3';
        title.style.textTransform = 'uppercase';
        title.style.color = palette.accent;
      }

      callout.querySelectorAll<HTMLElement>('p:not(.docsculptor-callout-title)').forEach((paragraph) => {
        paragraph.style.color = '#374151';
        paragraph.style.margin = '0 0 0.6em';
      });
      const lastParagraph = callout.querySelector<HTMLElement>(
        'p:not(.docsculptor-callout-title):last-of-type'
      );
      if (lastParagraph) lastParagraph.style.marginBottom = '0';
    });

    // Mermaid blocks are pre-rendered to SVG and kept on a single page
    const mermaidBlocks = element.querySelectorAll<HTMLElement>('.docsculptor-mermaid');
    mermaidBlocks.forEach((block) => {
      block.style.margin = '1.5em 0';
      block.style.padding = '0.5em';
      block.style.textAlign = 'center';
      block.style.breakInside = 'avoid';
      block.style.pageBreakInside = 'avoid';
      block.querySelectorAll<SVGElement>('svg').forEach((svg) => {
        svg.style.maxWidth = '100%';
        svg.style.height = 'auto';
      });
    });

    // Footnote sections get a subtle divider and compact type scale
    const footnoteSections = element.querySelectorAll<HTMLElement>('.footnotes');
    footnoteSections.forEach((section) => {
      section.style.marginTop = '2.5em';
      section.style.paddingTop = '1em';
      section.style.borderTop = '1px solid #d1d5db';
      section.style.fontSize = `${Math.max(11, settings.fontSize.body * 0.88)}px`;

      const heading = section.querySelector<HTMLElement>('h2');
      if (heading) {
        heading.style.display = 'block';
        heading.style.position = 'static';
        heading.style.width = 'auto';
        heading.style.height = 'auto';
        heading.style.margin = '0 0 0.6em';
        heading.style.overflow = 'visible';
        heading.style.clip = 'auto';
        heading.style.whiteSpace = 'normal';
        heading.style.fontFamily = settings.fonts.headings;
        heading.style.fontSize = `${Math.max(12, settings.fontSize.body * 0.95)}px`;
        heading.style.fontWeight = '700';
        heading.style.color = '#6b7280';
      }

      section.querySelectorAll<HTMLElement>('ol').forEach((list) => {
        list.style.margin = '0';
        list.style.paddingLeft = '1.35em';
      });
      section.querySelectorAll<HTMLElement>('li').forEach((item) => {
        item.style.margin = '0.35em 0';
      });
      section.querySelectorAll<HTMLElement>('p').forEach((paragraph) => {
        paragraph.style.margin = '0';
      });
      section.querySelectorAll<HTMLElement>('a').forEach((anchor) => {
        anchor.style.color = '#2563eb';
        anchor.style.textDecoration = 'none';
      });
    });

    // Keep images intact instead of slicing them across pages.
    element.querySelectorAll<HTMLElement>('img').forEach((image) => {
      image.style.maxWidth = '100%';
      image.style.height = 'auto';
      image.style.breakInside = 'avoid';
      image.style.pageBreakInside = 'avoid';
    });

    // html2canvas cannot paint ::marker, so inject real bullet/number markers
    // (and visible task-list checkboxes) after all list padding is finalised.
    applyImageExportListStyles(element);

    await ensureFontsLoaded(settings);

    // Add padding to prevent cutoff
    element.style.padding = '20px';
    element.style.pageBreakInside = 'auto';

    // Measure content in a hidden host matching html2pdf's container width so
    // long tables can be split into page-sized chunks with repeated headers and
    // headings/paragraphs can be kept away from page boundaries.
    const measureHost = document.createElement('div');
    measureHost.setAttribute('aria-hidden', 'true');
    measureHost.style.position = 'absolute';
    measureHost.style.left = '-100000px';
    measureHost.style.top = '0';
    measureHost.style.width = `${innerWidthPx}px`;
    measureHost.style.pointerEvents = 'none';
    measureHost.style.visibility = 'hidden';
    document.body.appendChild(measureHost);
    measureHost.appendChild(element);
    try {
      if (element.querySelector('table')) {
        paginateTablesForImageExport(element, pageHeightPx);
      }
      applyImageExportPagination(element, pageHeightPx);
    } finally {
      measureHost.remove();
    }

    onProgress(30);

    const options = {
      margin: [settings.margins.top, settings.margins.right, settings.margins.bottom, settings.margins.left],
      filename: `${fileName}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { 
        scale: 2,
        useCORS: true,
        allowTaint: true,
        scrollX: 0,
        scrollY: 0,
        letterRendering: true
      },
      jsPDF: { 
        unit: 'mm', 
        format: settings.pageFormat.toLowerCase(),
        orientation: settings.orientation
      },
      pagebreak: {
        // Avoid-all pushed whole blocks to the next page and left large gaps.
        // Keep CSS-driven breaks and only avoid splitting the specific blocks
        // that should stay intact (longer ones still split naturally).
        mode: ['css', 'legacy'],
        before: `.${PAGE_BREAK_CLASS}`,
        avoid: IMAGE_EXPORT_AVOID_SELECTORS,
      },
      enableLinks: false
    };

    onProgress(60);

    type PdfLink = {
      left: number;
      top: number;
      width: number;
      height: number;
      page: number;
      target?: {
        page: number;
        top: number;
      };
      url?: string;
    };

    const documentTitle = resolveDocumentTitle(htmlContent, fileName, settings.coverTitle);
    const formattedDate = formatPdfDate();

    const pdfLinks: PdfLink[] = [];

    try {
      const worker = html2pdf().from(element).set(options).toContainer()
        .get('container')
        .then((container: HTMLElement) => {
          const containerRect = container.getBoundingClientRect();
          const scale = innerWidth / containerRect.width;
          const getPosition = (rect: DOMRect) => {
            const top = (rect.top - containerRect.top) * scale;
            return {
              left: settings.margins.left + (rect.left - containerRect.left) * scale,
              top: settings.margins.top + top % innerHeight,
              page: Math.floor(top / innerHeight) + 1,
              width: rect.width * scale,
              height: rect.height * scale
            };
          };

          container.querySelectorAll('a').forEach((anchor) => {
            const href = anchor.getAttribute('href');
            if (!href) return;

            const targetId = href.startsWith('#') ? href.slice(1) : null;
            const target = targetId ? container.querySelector(`#${CSS.escape(targetId)}`) : null;
            const targetPosition = target
              ? getPosition(target.getBoundingClientRect())
              : undefined;

            anchor.getClientRects();
            Array.from(anchor.getClientRects()).forEach((rect) => {
              const position = getPosition(rect);
              pdfLinks.push({
                ...position,
                target: targetPosition
                  ? { page: targetPosition.page, top: targetPosition.top }
                  : undefined,
                url: targetPosition ? undefined : (anchor as HTMLAnchorElement).href
              });
            });
          });
        })
        .toPdf().get('pdf').then((pdf) => {
          if (settings.includeCoverPage) {
            pdf.insertPage(1);
            renderPdfCoverPage(pdf, {
              title: documentTitle,
              subtitle: settings.coverSubtitle,
              author: settings.coverAuthor,
              date: formattedDate,
              settings,
            });
          }

          const pageOffset = settings.includeCoverPage ? 1 : 0;
          const totalPages = pdf.getNumberOfPages();
          pdfLinks.forEach((link) => {
            const linkPage = link.page + pageOffset;
            if (linkPage < 1 || linkPage > totalPages) return;
            pdf.setPage(linkPage);
            pdf.link(
              link.left,
              link.top,
              link.width,
              link.height,
              link.target
                ? { pageNumber: Math.min(link.target.page + pageOffset, totalPages), top: link.target.top }
                : { url: link.url }
            );
          });

          renderPdfRunningChrome(pdf, {
            title: documentTitle,
            date: formattedDate,
            settings,
          });
        });

      if (output === 'blob') {
        return await worker.outputPdf('blob');
      }

      await worker.save();
    } finally {
      element.remove();
      exportStyles.remove();
    }
  };

  const exportToPdf = async (
    htmlContent: string,
    fileName: string,
    settings: PdfSettings
  ) => {
    setIsExporting(true);
    setExportProgress(0);

    try {
      if (settings.exportMode === 'text') {
        setExportProgress(50);
        await exportTextToPdf(htmlContent, fileName, settings);
        setExportProgress(100);
      } else {
        await exportImageToPdf(htmlContent, fileName, settings, 'save', setExportProgress);
      }
    } catch (error) {
      console.error('Export failed:', error);
      throw error;
    } finally {
      setTimeout(() => {
        setIsExporting(false);
        setExportProgress(0);
      }, 1000);
    }
  };

  const exportToPdfBlob = async (
    htmlContent: string,
    fileName: string,
    settings: PdfSettings,
    onProgress: (percent: number) => void = () => {}
  ): Promise<Blob> => {
    if (settings.exportMode === 'text') {
      onProgress(50);
      const blob = await exportTextToPdfBlob(htmlContent, fileName, settings);
      onProgress(100);
      return blob;
    }

    const blob = await exportImageToPdf(
      htmlContent,
      fileName,
      settings,
      'blob',
      onProgress
    );
    if (!blob) {
      throw new Error('PDF generation did not return a blob');
    }
    return blob;
  };

  const downloadPdf = async (
    htmlContent: string,
    fileName: string,
    settings: PdfSettings
  ) => {
    const blob = await exportToPdfBlob(htmlContent, fileName, settings);
    downloadBlob(blob, `${fileName}.pdf`);
  };

  return {
    exportToPdf,
    exportToPdfBlob,
    downloadPdf,
    isExporting,
    exportProgress
  };
};