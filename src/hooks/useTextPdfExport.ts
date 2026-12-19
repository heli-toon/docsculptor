import jsPDF from 'jspdf';
import { CALLOUT_STYLES, getCalloutType } from '../constants/callouts';
import type { PdfSettings } from '../types';
import { downloadBlob } from '../utils/download';
import { isPageBreakElement } from '../utils/pageBreak';
import {
  fixPdfFontCollectionsBlob,
  registerEmbeddedPdfFonts,
} from '../utils/pdfFontEmbedding';
import { formatPdfDate, resolveDocumentTitle } from '../utils/pdfTokens';
import { renderPdfCoverPage, renderPdfRunningChrome } from '../utils/pdfPageChrome';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import {
  computeTableColumnWidths,
  getTableCellAlignment,
  type TableCellAlignment,
} from '../utils/tableLayout';

const EMOJI_FALLBACK_LABELS: Record<string, string> = {
  '🚀': '[rocket]',
  '💻': '[laptop]',
  '📊': '[chart]',
  '🔒': '[lock]',
  '⚡': '[bolt]',
  '✅': '[check]',
  '❌': '[cross]',
  '⚠': '[warning]',
  '🌍': '[globe]',
  '✨': '[sparkles]',
  '🎨': '[art]',
  '📱': '[phone]',
  '🔥': '[fire]',
  '💡': '[idea]',
  '🎯': '[target]',
  '🌟': '[star]',
  '😀': '[grin]',
  '😊': '[smile]',
  '❤': '[heart]',
};

const EMOJI_SEQUENCE_PATTERN =
  /(?:\p{Extended_Pictographic}|[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}])\uFE0F?(?:\u200D(?:\p{Extended_Pictographic}|[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}])\uFE0F?)*/gu;

const replaceEmojiFallbacks = (text: string): string =>
  text.replace(EMOJI_SEQUENCE_PATTERN, (match) => {
    const base = Array.from(match).find(
      (character) => character !== '\uFE0F' && character !== '\u200D'
    );
    if (!base) return '';
    if (base === '©' || base === '®' || base === '™') return match;
    return EMOJI_FALLBACK_LABELS[base] ?? '[emoji]';
  });

type InlineFontStyle = 'normal' | 'bold' | 'italic' | 'bolditalic';

interface InlineRun {
  text: string;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  isCode: boolean;
  unicode: boolean;
  href?: string;
}

interface PlacedSegment extends InlineRun {
  width: number;
}

type RenderedLine = PlacedSegment[];

const resolveInlineFontStyle = (run: Pick<InlineRun, 'bold' | 'italic'>): InlineFontStyle => {
  if (run.bold && run.italic) return 'bolditalic';
  if (run.bold) return 'bold';
  if (run.italic) return 'italic';
  return 'normal';
};

const sameInlineRunStyle = (a: InlineRun, b: InlineRun): boolean =>
  a.fontFamily === b.fontFamily &&
  a.bold === b.bold &&
  a.italic === b.italic &&
  a.underline === b.underline &&
  a.strike === b.strike &&
  a.isCode === b.isCode &&
  a.unicode === b.unicode &&
  a.href === b.href;

export const useTextPdfExport = () => {
  const generateTextPdf = async (
    htmlContent: string,
    fileName: string,
    settings: PdfSettings
  ) => {
    // Create a temporary element to parse HTML
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = sanitizeHtml(htmlContent);
    tempDiv.style.position = 'absolute';
    tempDiv.style.left = '-9999px';
    document.body.appendChild(tempDiv);

    try {
      const pdf = new jsPDF({
        orientation: settings.orientation,
        unit: 'mm',
        format: {
          A4: 'a4',
          Letter: 'letter',
          Legal: 'legal'
        }[settings.pageFormat]
      });

      const resolvedFonts = await registerEmbeddedPdfFonts(pdf, settings);
      const bodyPdfFont = resolvedFonts.body;
      const headingPdfFont = resolvedFonts.headings;
      const codePdfFont = resolvedFonts.code;
      const bodyUnicode = resolvedFonts.unicode.body;
      const headingUnicode = resolvedFonts.unicode.headings;
      const codeUnicode = resolvedFonts.unicode.code;

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = settings.margins.left;
      const maxWidth = pageWidth - settings.margins.left - settings.margins.right;
      
      let yPosition = settings.margins.top;
      const lineHeight = settings.fontSize.body * 0.35;
      const contentBottom = pageHeight - settings.margins.bottom;
      const documentTitle = resolveDocumentTitle(htmlContent, fileName, settings.coverTitle);
      const formattedDate = formatPdfDate();

      if (settings.includeCoverPage) {
        renderPdfCoverPage(pdf, {
          title: documentTitle,
          subtitle: settings.coverSubtitle,
          author: settings.coverAuthor,
          date: formattedDate,
          settings,
          fonts: { body: bodyPdfFont, headings: headingPdfFont },
          unicode: bodyUnicode,
        });
        pdf.addPage();
        yPosition = settings.margins.top;
      }

      const checkPageBreak = (neededHeight: number) => {
        if (yPosition > settings.margins.top && yPosition + neededHeight > contentBottom) {
          pdf.addPage();
          yPosition = settings.margins.top;
        }
      };

      const renderLines = (
        lines: string[],
        x: number,
        lineSpacing: number,
        fontSize = settings.fontSize.body
      ) => {
        const renderedLineHeight = fontSize * 0.35 * lineSpacing;
        for (const line of lines) {
          checkPageBreak(renderedLineHeight);
          pdf.text(line, x, yPosition);
          yPosition += renderedLineHeight;
        }
      };

      // Clean text function
      const cleanText = (
        text: string,
        preserveSpacing = false,
        unicode = false,
        trim = true
      ): string => {
        // Embedded fonts have no color-emoji glyphs. Replace pictographs with
        // readable fallback labels before stripping any remaining unsupported
        // characters so emoji-only cells never become blank.
        let cleaned = replaceEmojiFallbacks(text)
          .replace(/[\u{1F000}-\u{1FAFF}]/gu, '')
          .replace(/[\u{FE00}-\u{FE0F}]/gu, '')
          .replace(/[\u{E000}-\u{F8FF}]/gu, '')
          .replace(/[\u{200B}-\u{200D}\u{FEFF}]/gu, '');

        if (!unicode) {
          cleaned = cleaned
            .replace(/[\u{2600}-\u{27FF}]/gu, '') // Miscellaneous symbols
            .replace(/[\u{1F900}-\u{1FAFF}]/gu, '') // Extended symbols and pictographs
            .replace(/[\u{2000}-\u{206F}]/gu, '') // General punctuation that might contain emoji modifiers
            // Replace arrows and special characters
            .replace(/→/g, '->')
            .replace(/←/g, '<-')
            .replace(/↑/g, '^')
            .replace(/↓/g, 'v')
            .replace(/…/g, '...')
            // Replace smart quotes
            .replace(/[""]/g, '"')
            .replace(/['']/g, "'");
        }

        if (preserveSpacing) {
          // For code blocks, preserve spacing but still normalize line breaks
          cleaned = cleaned.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        } else {
          // For regular text, normalize whitespace
          cleaned = cleaned.replace(/\s+/g, ' ');

          // WinAnsi fonts cannot measure accented text reliably, so strip
          // unsupported edge characters. Embedded Unicode fonts keep them.
          if (!unicode && trim) {
            cleaned = cleaned
              .replace(/^[^\w\s<>\u005B\u005D]+/, '') // Remove non-word, non-space chars at start (keep < > [])
              .replace(/[^\w\s.!?;:,\-()<>\u005B\u005D]+$/, ''); // Remove non-word chars at end (keep punctuation and < >)
          }
        }

        return trim ? cleaned.trim() : cleaned;
      };

      const MATH_FALLBACK_TEXT = '[Mathematical Equation - View in Image PDF mode]';

      // Get clean text content while preserving HTML entities
      const getCleanTextContent = (
        element: Element,
        preserveSpacing = false,
        unicode = bodyUnicode
      ): string => {
        // Create a temporary div to decode HTML entities properly
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = element.innerHTML;

        // Never leak KaTeX's hidden MathML/TeX annotations into the text PDF;
        // replace every inline equation with the same clear fallback notice
        // used for display equations.
        tempDiv.querySelectorAll('.katex').forEach((math) => {
          math.replaceWith(document.createTextNode(` ${MATH_FALLBACK_TEXT} `));
        });

        const textContent = tempDiv.textContent || tempDiv.innerText || '';
        return cleanText(textContent, preserveSpacing, unicode);
      };

      type PdfPosition = {
        page: number;
        top: number;
      };

      type PendingPdfLink = {
        page: number;
        x: number;
        y: number;
        width: number;
        height: number;
        targetId?: string;
        url?: string;
      };

      const headingPositions = new Map<string, PdfPosition>();
      const pendingPdfLinks: PendingPdfLink[] = [];

      interface InlineBaseState {
        fontFamily: string;
        bold: boolean;
        italic: boolean;
        unicode: boolean;
      }

      const collectInlineRuns = (root: Element, base: InlineBaseState): InlineRun[] => {
        const runs: InlineRun[] = [];

        const appendText = (
          text: string,
          state: InlineBaseState & { underline?: boolean; strike?: boolean; isCode?: boolean; href?: string }
        ) => {
          if (!text) return;
          const isLineBreak = text === '\n';
          const cleaned = isLineBreak ? text : cleanText(text, false, state.unicode, false);
          if (!cleaned) return;

          const run: InlineRun = {
            text: cleaned,
            fontFamily: state.fontFamily,
            bold: state.bold,
            italic: state.italic,
            underline: state.underline ?? false,
            strike: state.strike ?? false,
            isCode: state.isCode ?? false,
            unicode: state.unicode,
            href: state.href,
          };

          const previous = runs[runs.length - 1];
          if (previous && !isLineBreak && previous.text !== '\n' && sameInlineRunStyle(previous, run)) {
            previous.text += cleaned;
          } else {
            runs.push(run);
          }
        };

        const walk = (
          node: Node,
          state: InlineBaseState & { underline?: boolean; strike?: boolean; isCode?: boolean; href?: string }
        ) => {
          if (node.nodeType === Node.TEXT_NODE) {
            appendText(node.textContent ?? '', state);
            return;
          }
          if (node.nodeType !== Node.ELEMENT_NODE) return;

          const element = node as Element;
          if (element.closest('.katex, .katex-display')) {
            appendText(` ${MATH_FALLBACK_TEXT} `, state);
            return;
          }

          const tag = element.tagName.toLowerCase();
          if (tag === 'br') {
            appendText('\n', state);
            return;
          }
          if (tag === 'img') {
            const alt = element.getAttribute('alt');
            if (alt) appendText(`[Image: ${alt}]`, state);
            return;
          }

          const next = { ...state };
          if (tag === 'strong' || tag === 'b') next.bold = true;
          if (tag === 'em' || tag === 'i') next.italic = true;
          if (tag === 'del' || tag === 's' || tag === 'strike') next.strike = true;
          if (tag === 'u' || tag === 'ins') next.underline = true;
          if (tag === 'code' || tag === 'kbd' || tag === 'samp' || tag === 'tt') {
            next.fontFamily = codePdfFont;
            next.unicode = codeUnicode;
            next.isCode = true;
          }
          if (tag === 'a') {
            const href = element.getAttribute('href');
            if (href) next.href = href;
          }

          for (const child of Array.from(element.childNodes)) {
            walk(child, next);
          }
        };

        const baseState = { ...base, underline: false, strike: false, isCode: false, href: undefined };
        for (const child of Array.from(root.childNodes)) {
          walk(child, baseState);
        }
        return runs;
      };

      const measureInlineText = (text: string, run: InlineRun, fontSize: number): number => {
        pdf.setFont(run.fontFamily, resolveInlineFontStyle(run));
        pdf.setFontSize(fontSize);
        return pdf.getTextWidth(text);
      };

      const wrapInlineRuns = (
        runs: InlineRun[],
        maxWidth: number,
        fontSize: number
      ): RenderedLine[] => {
        const lines: RenderedLine[] = [];
        let current: RenderedLine = [];
        let currentWidth = 0;
        let pendingSpace = false;

        const addSegment = (run: InlineRun, text: string) => {
          if (!text) return;
          const width = measureInlineText(text, run, fontSize);
          const previous = current[current.length - 1];
          if (previous && sameInlineRunStyle(previous, run)) {
            previous.text += text;
            previous.width += width;
          } else {
            current.push({ ...run, text, width });
          }
          currentWidth += width;
        };

        const flushLine = () => {
          lines.push(current);
          current = [];
          currentWidth = 0;
          pendingSpace = false;
        };

        for (const run of runs) {
          if (run.text === '\n') {
            flushLine();
            continue;
          }

          for (const part of run.text.split(/(\s+)/)) {
            if (!part) continue;
            if (/^\s+$/.test(part)) {
              if (current.length > 0) pendingSpace = true;
              continue;
            }

            let remaining = part;
            while (remaining.length > 0) {
              const wordWidth = measureInlineText(remaining, run, fontSize);
              const spaceWidth =
                current.length > 0 && pendingSpace
                  ? measureInlineText(' ', run, fontSize)
                  : 0;

              if (currentWidth + spaceWidth + wordWidth <= maxWidth) {
                if (spaceWidth > 0) addSegment(run, ' ');
                addSegment(run, remaining);
                pendingSpace = false;
                remaining = '';
                continue;
              }

              if (current.length > 0) {
                flushLine();
                continue;
              }

              // A single word wider than the available line: split by character
              // so long URLs or identifiers still stay inside the page.
              let chunk = '';
              for (const character of remaining) {
                const candidate = chunk + character;
                if (chunk.length > 0 && measureInlineText(candidate, run, fontSize) > maxWidth) {
                  break;
                }
                chunk = candidate;
              }
              if (!chunk) chunk = Array.from(remaining)[0] ?? '';
              addSegment(run, chunk);
              remaining = remaining.slice(chunk.length);
              if (remaining.length > 0) flushLine();
            }
          }
        }

        if (current.length > 0 || lines.length === 0) {
          lines.push(current);
        }
        return lines;
      };

      const addLinkAnnotation = (
        href: string | undefined,
        x: number,
        baselineY: number,
        width: number,
        fontSize: number
      ) => {
        if (!href || width <= 0) return;
        const rect = {
          page: pdf.getNumberOfPages(),
          x,
          y: baselineY - fontSize * 0.30,
          width,
          height: Math.max(2, fontSize * 0.35),
        };
        if (href.startsWith('#')) {
          pendingPdfLinks.push({ ...rect, targetId: href.slice(1) });
        } else if (!href.toLowerCase().startsWith('javascript:')) {
          pendingPdfLinks.push({ ...rect, url: href });
        }
      };

      const renderInlineRuns = (
        runs: InlineRun[],
        options: {
          leftX: number;
          textX: number;
          maxWidth: number;
          fontSize?: number;
          lineSpacing?: number;
          prefix?: InlineRun;
        }
      ) => {
        if (!runs.some((run) => run.text.trim().length > 0)) return;

        const fontSize = options.fontSize ?? settings.fontSize.body;
        const lineSpacing = options.lineSpacing ?? 1.2;
        const lines = wrapInlineRuns(runs, Math.max(10, options.maxWidth), fontSize);
        const renderedLineHeight = fontSize * 0.35 * lineSpacing;
        let prefixDrawn = false;

        for (const line of lines) {
          checkPageBreak(renderedLineHeight);
          const baselineY = yPosition;

          if (!prefixDrawn && options.prefix && line.length > 0) {
            pdf.setFont(options.prefix.fontFamily, resolveInlineFontStyle(options.prefix));
            pdf.setFontSize(fontSize);
            pdf.text(options.prefix.text, options.leftX, baselineY);
            addLinkAnnotation(options.prefix.href, options.leftX, baselineY, measureInlineText(options.prefix.text, options.prefix, fontSize), fontSize);
            prefixDrawn = true;
          }

          let cursorX = options.textX;
          for (const segment of line) {
            pdf.setFont(segment.fontFamily, resolveInlineFontStyle(segment));
            pdf.setFontSize(fontSize);

            if (segment.isCode) {
              pdf.setFillColor(243, 244, 246);
              pdf.rect(
                cursorX - 0.2,
                baselineY - fontSize * 0.30,
                segment.width + 0.4,
                Math.max(2, fontSize * 0.38),
                'F'
              );
            }

            pdf.text(segment.text, cursorX, baselineY);

            if (segment.underline) {
              pdf.setDrawColor(40, 40, 40);
              pdf.setLineWidth(0.2);
              pdf.line(
                cursorX,
                baselineY + fontSize * 0.06,
                cursorX + segment.width,
                baselineY + fontSize * 0.06
              );
            }
            if (segment.strike) {
              pdf.setDrawColor(40, 40, 40);
              pdf.setLineWidth(0.25);
              pdf.line(
                cursorX,
                baselineY - fontSize * 0.10,
                cursorX + segment.width,
                baselineY - fontSize * 0.10
              );
            }

            addLinkAnnotation(segment.href, cursorX, baselineY, segment.width, fontSize);
            cursorX += segment.width;
          }

          yPosition += renderedLineHeight;
        }
      };

      const bodyInlineBase: InlineBaseState = {
        fontFamily: bodyPdfFont,
        bold: false,
        italic: false,
        unicode: bodyUnicode,
      };

      // Process inline elements within a container
      const processInlineText = (element: Element): void => {
        const runs = collectInlineRuns(element, bodyInlineBase);
        renderInlineRuns(runs, {
          leftX: margin,
          textX: margin,
          maxWidth,
          fontSize: settings.fontSize.body,
          lineSpacing: 1.2,
        });
      };

      // Render ordered and unordered lists (also reused by the footnotes section)
      const renderList = (list: Element, depth = 0): void => {
        const isOrdered = list.tagName.toLowerCase() === 'ol';
        // Only process this list's immediate items. Descendant items belong to
        // nested lists and are rendered recursively below.
        const listItems = Array.from(list.children).filter(
          (child): child is HTMLLIElement => child.tagName.toLowerCase() === 'li'
        );
        let itemNumber = isOrdered ? Number(list.getAttribute('start') || 1) : 0;

        listItems.forEach((li) => {
          if (isOrdered && li.hasAttribute('value')) {
            itemNumber = Number(li.getAttribute('value'));
          }

          // Exclude nested lists and footnote back-links from the item's own text;
          // nested lists render separately and the return arrow is not meaningful
          // in a text PDF.
          const itemContent = li.cloneNode(true) as Element;
          itemContent.querySelectorAll('ul, ol, .data-footnote-backref').forEach((nodeToRemove) =>
            nodeToRemove.remove()
          );
          const runs = collectInlineRuns(itemContent, bodyInlineBase);
          const bullet = isOrdered ? `${itemNumber}. ` : '• ';
          const listX = margin + 5 + (depth * 5);
          const availableWidth = pageWidth - settings.margins.right - listX;

          if (runs.some((run) => run.text.trim().length > 0)) {
            pdf.setFont(bodyPdfFont, 'normal');
            pdf.setFontSize(settings.fontSize.body);

            const bulletWidth = pdf.getTextWidth(bullet);
            renderInlineRuns(runs, {
              leftX: listX,
              textX: listX + bulletWidth,
              maxWidth: Math.max(10, availableWidth - bulletWidth),
              fontSize: settings.fontSize.body,
              lineSpacing: 1.2,
              prefix: {
                text: bullet,
                fontFamily: bodyPdfFont,
                bold: false,
                italic: false,
                underline: false,
                strike: false,
                isCode: false,
                unicode: bodyUnicode,
              },
            });
            yPosition += 1; // Reduced spacing
          }

          const nestedLists = Array.from(li.children).filter(child => {
            const childTag = child.tagName.toLowerCase();
            return childTag === 'ul' || childTag === 'ol';
          });
          nestedLists.forEach(nestedList => renderList(nestedList, depth + 1));

          if (isOrdered) itemNumber += 1;
        });
      };

      // Process elements with proper hierarchy
      const processNode = (node: Node): void => {
        if (node.nodeType !== Node.ELEMENT_NODE) return;

        const element = node as Element;
        const tagName = element.tagName.toLowerCase();

        // Skip if this element was already processed as part of a parent
        if (element.closest('pre') && tagName !== 'pre') return;
        
        // Skip KaTeX elements entirely - don't try to extract text from them
        if (element.classList.contains('katex') || 
            element.classList.contains('katex-display') ||
            element.classList.contains('katex-html') ||
            element.closest('.katex')) {
          return;
        }

        // Honor explicit manual page breaks
        if (isPageBreakElement(element)) {
          if (yPosition > settings.margins.top) {
            pdf.addPage();
            yPosition = settings.margins.top;
          }
          return;
        }

        // GitHub-style callouts: render a colored label followed by the body
        if (element.classList.contains('docsculptor-callout')) {
          const type = getCalloutType(element.className) ?? 'note';
          const palette = CALLOUT_STYLES[type];
          const titleElement = element.querySelector('.docsculptor-callout-title');
          const label = titleElement
            ? getCleanTextContent(titleElement, false, headingUnicode)
            : palette.label;

          yPosition += 4;
          checkPageBreak(lineHeight * 3);
          pdf.setFont(headingPdfFont, 'bold');
          pdf.setFontSize(Math.max(settings.fontSize.body - 1, 9));
          pdf.setTextColor(...palette.accentRgb);
          pdf.text(label.toUpperCase(), margin, yPosition);
          pdf.setTextColor(0, 0, 0);
          yPosition += lineHeight * 1.5;

          for (const child of Array.from(element.children)) {
            if (child.classList.contains('docsculptor-callout-title')) continue;
            processNode(child);
          }

          yPosition += 4;
          return;
        }

        // GFM footnotes: divider, label, and a compact ordered list
        if (tagName === 'section' && element.classList.contains('footnotes')) {
          checkPageBreak(18);
          yPosition += 6;
          pdf.setDrawColor(200, 200, 200);
          pdf.setLineWidth(0.3);
          pdf.line(margin, yPosition, pageWidth - settings.margins.right, yPosition);
          yPosition += 7;

          pdf.setFont(headingPdfFont, 'bold');
          pdf.setFontSize(Math.max(settings.fontSize.body - 1, 9));
          pdf.setTextColor(100, 100, 100);
          pdf.text('Footnotes', margin, yPosition);
          pdf.setTextColor(0, 0, 0);
          yPosition += lineHeight * 1.5;

          const footnoteList = element.querySelector('ol');
          if (footnoteList) {
            renderList(footnoteList);
          } else {
            for (const child of Array.from(element.children)) {
              processNode(child);
            }
          }

          yPosition += 4;
          return;
        }

        switch (tagName) {
          case 'h1':
          case 'h2':
          case 'h3':
          case 'h4':
          case 'h5':
          case 'h6': {
            const level = parseInt(tagName[1]);
            const fontSize = Math.max(settings.fontSize.headings - (level - 1) * 3, settings.fontSize.body + 2);
            const text = getCleanTextContent(element, false, headingUnicode);
            
            if (text.trim()) {
              yPosition += 5; // Reduced from 8
              pdf.setFont(headingPdfFont, 'bold');
              pdf.setFontSize(fontSize);
              
              const lines = pdf.splitTextToSize(text, maxWidth);
              checkPageBreak(lines.length * fontSize * 0.35 * 1.3);
              const headingId = element.getAttribute('id');
              if (headingId) {
                headingPositions.set(headingId, {
                  page: pdf.getNumberOfPages(),
                  top: yPosition
                });
              }
              renderLines(lines, margin, 1.3, fontSize);
              yPosition += 4; // Reduced spacing after heading
            }
            break;
          }

          case 'p': {
            // Minimal spacing before paragraph, especially after headings
            yPosition += 1; // Reduced from 3
            processInlineText(element);
            yPosition += 2; // Reduced from 4
            break;
          }

          case 'pre': {
            const text = getCleanTextContent(element, true, codeUnicode); // Preserve spacing for code
            const isMermaidBlock = element.querySelector('code.language-mermaid') !== null;

            if (text.trim()) {
              yPosition += 5; // Reduced from 8

              if (isMermaidBlock) {
                pdf.setFont(headingPdfFont, 'bold');
                pdf.setFontSize(Math.max(settings.fontSize.body - 1, 10));
                pdf.text('Mermaid Diagram', margin, yPosition);
                yPosition += lineHeight * 1.4;

                pdf.setFont(bodyPdfFont, 'italic');
                pdf.setFontSize(Math.max(settings.fontSize.body - 2, 9));
                pdf.setTextColor(100, 100, 100);
                pdf.text('Rendered diagram available in Image PDF mode.', margin, yPosition);
                pdf.setTextColor(0, 0, 0);
                yPosition += lineHeight * 1.4;
              }

              pdf.setFont(codePdfFont, 'normal');
              pdf.setFontSize(Math.max(settings.fontSize.code, 8));

              // The code panel is inset from the page margins on both sides, so
              // wrap every line to that inner width instead of clipping it.
              const codeWidth = Math.max(10, maxWidth - 10);
              
              // Split by actual line breaks and process each line
              const lines = text.split('\n');
              for (let i = 0; i < lines.length; i++) {
                // Tabs have no reliable width in jsPDF, so expand them first.
                const line = lines[i].replace(/\t/g, '    ');
                // Preserve empty lines in code blocks
                if (line.length === 0) {
                  checkPageBreak(lineHeight * 1.1);
                  yPosition += lineHeight * 1.1;
                } else {
                  // Handle long lines by wrapping them
                  const wrappedLines = pdf.splitTextToSize(line, codeWidth);
                  renderLines(wrappedLines, margin + 5, 1.1, Math.max(settings.fontSize.code, 8));
                }
              }
              yPosition += 5; // Reduced from 8
            }
            break;
          }

          case 'hr': {
            checkPageBreak(10); // Reduced from 15
            yPosition += 6; // Reduced from 10
            pdf.setLineWidth(0.5);
            pdf.line(margin, yPosition, pageWidth - settings.margins.right, yPosition);
            yPosition += 6; // Reduced from 10
            break;
          }

          case 'ul':
          case 'ol': {
            yPosition += 3; // Reduced from 5
            renderList(element);
            yPosition += 3; // Reduced from 5
            break;
          }

          case 'table': {
            yPosition += 5;

            type TableCellData = {
              text: string;
              runs: InlineRun[];
              align: TableCellAlignment;
            };
            type TableRowData = TableCellData[];

            const extractCells = (row: Element): TableCellData[] =>
              Array.from(row.children)
                .filter((child) => ['th', 'td'].includes(child.tagName.toLowerCase()))
                .map((cell) => ({
                  text: getCleanTextContent(cell, false),
                  runs: collectInlineRuns(cell, bodyInlineBase),
                  align: getTableCellAlignment(cell),
                }));

            const headerElements = Array.from(element.querySelectorAll('thead tr'));
            const bodyElements = Array.from(element.querySelectorAll('tbody tr'));
            const fallbackRows =
              headerElements.length === 0 && bodyElements.length === 0
                ? Array.from(element.querySelectorAll('tr'))
                : [];

            const headerRowsRaw = headerElements
              .map(extractCells)
              .filter((row) => row.some((cell) => cell.text.trim()));
            const bodyRowsRaw = (bodyElements.length > 0 ? bodyElements : fallbackRows)
              .map(extractCells)
              .filter((row) => row.some((cell) => cell.text.trim()));

            if (headerRowsRaw.length > 0 || bodyRowsRaw.length > 0) {
              const numCols = Math.max(
                1,
                ...headerRowsRaw.map((row) => row.length),
                ...bodyRowsRaw.map((row) => row.length)
              );
              const normalizeRow = (row: TableCellData[]): TableRowData =>
                Array.from({ length: numCols }, (_, index) =>
                  row[index] ?? { text: '', runs: [], align: 'left' as const }
                );

              const headerRows = headerRowsRaw.map(normalizeRow);
              const bodyRows = bodyRowsRaw.map(normalizeRow);

              const tableWidth = Math.max(20, maxWidth - 10);
              const startX = margin + 5;
              const tableFontSize = settings.fontSize.body - 1;
              const cellPadding = 4;
              const lineSpacing = lineHeight * 1.1;

              pdf.setFontSize(tableFontSize);

              const desiredWidths = new Array<number>(numCols).fill(0);
              const minWidths = new Array<number>(numCols).fill(0);
              const measureRow = (row: TableRowData, isHeader: boolean) => {
                pdf.setFont(bodyPdfFont, isHeader ? 'bold' : 'normal');
                row.forEach((cell, colIndex) => {
                  const textWidth = pdf.getTextWidth(cell.text) + cellPadding;
                  desiredWidths[colIndex] = Math.max(desiredWidths[colIndex], textWidth);

                  const words = cell.text.split(/\s+/).filter(Boolean);
                  const longestWord = words.reduce(
                    (max, word) => Math.max(max, pdf.getTextWidth(word)),
                    0
                  );
                  minWidths[colIndex] = Math.max(
                    minWidths[colIndex],
                    longestWord * 1.05 + cellPadding
                  );
                });
              };
              headerRows.forEach((row) => measureRow(row, true));
              bodyRows.forEach((row) => measureRow(row, false));

              const colWidths = computeTableColumnWidths({
                tableWidth,
                desiredWidths,
                minWidths,
                minColumnWidth: Math.min(12, tableWidth / numCols),
                maxColumnWidth: Math.max(20, tableWidth * 0.55),
              });
              const colX: number[] = [];
              let runningX = startX;
              colWidths.forEach((width) => {
                colX.push(runningX);
                runningX += width;
              });

              const layoutCell = (
                cell: TableCellData,
                colIndex: number,
                isHeader: boolean
              ): RenderedLine[] => {
                const cellWidth = Math.max(4, colWidths[colIndex] - cellPadding);
                const runs = cell.runs
                  .filter((run) => run.text.length > 0)
                  .map((run) => (isHeader ? { ...run, bold: true } : run));
                if (runs.length === 0) return [];

                const first = runs[0];
                const uniform = runs.every(
                  (run) =>
                    run.fontFamily === first.fontFamily &&
                    run.bold === first.bold &&
                    run.italic === first.italic &&
                    !run.underline &&
                    !run.strike &&
                    !run.href
                );

                if (uniform) {
                  pdf.setFont(first.fontFamily, resolveInlineFontStyle(first));
                  pdf.setFontSize(tableFontSize);
                  return (pdf.splitTextToSize(cell.text, cellWidth) as string[]).map(
                    (line: string) => {
                      const width = measureInlineText(line, first, tableFontSize);
                      return line ? [{ ...first, text: line, width }] : [];
                    }
                  );
                }

                return wrapInlineRuns(runs, cellWidth, tableFontSize);
              };

              const layoutRow = (row: TableRowData, isHeader: boolean): RenderedLine[][] =>
                row.map((cell, colIndex) => layoutCell(cell, colIndex, isHeader));
              const rowHeightFor = (lines: RenderedLine[][]): number =>
                Math.max(
                  lineHeight * 2.5,
                  ...lines.map((cellLines) => cellLines.length * lineSpacing + 4)
                );

              pdf.setFont(bodyPdfFont, 'normal');
              pdf.setFontSize(tableFontSize);
              pdf.setLineWidth(0.2);

              const drawTableRow = (
                row: TableRowData,
                cellLines: RenderedLine[][],
                rowHeight: number,
                isHeader: boolean
              ) => {
                const rowTop = yPosition;

                if (isHeader) {
                  pdf.setFillColor(245, 245, 245);
                  pdf.rect(startX, rowTop, tableWidth, rowHeight, 'F');
                }

                row.forEach((cell, colIndex) => {
                  const x = colX[colIndex];
                  const width = colWidths[colIndex];

                  pdf.setDrawColor(200, 200, 200);
                  pdf.setFont(bodyPdfFont, isHeader ? 'bold' : 'normal');
                  pdf.setFontSize(tableFontSize);
                  pdf.rect(x, rowTop, width, rowHeight);

                  const lines = cellLines[colIndex];
                  const blockHeight = lines.length * lineSpacing;
                  const firstBaseline = rowTop + Math.max(2, (rowHeight - blockHeight) / 2) + lineHeight;

                  lines.forEach((segments, lineIndex) => {
                    if (segments.length === 0) return;
                    const lineWidth = segments.reduce((total, segment) => total + segment.width, 0);
                    let textX = x + 2;
                    if (cell.align === 'center') {
                      textX = x + Math.max(2, (width - lineWidth) / 2);
                    } else if (cell.align === 'right') {
                      textX = x + Math.max(2, width - 2 - lineWidth);
                    }
                    const baselineY = firstBaseline + lineIndex * lineSpacing;

                    for (const segment of segments) {
                      pdf.setFont(segment.fontFamily, resolveInlineFontStyle(segment));
                      pdf.setFontSize(tableFontSize);

                      if (segment.isCode) {
                        pdf.setFillColor(243, 244, 246);
                        pdf.rect(
                          textX - 0.2,
                          baselineY - tableFontSize * 0.30,
                          segment.width + 0.4,
                          Math.max(2, tableFontSize * 0.38),
                          'F'
                        );
                      }

                      pdf.text(segment.text, textX, baselineY);

                      if (segment.underline) {
                        pdf.setDrawColor(40, 40, 40);
                        pdf.setLineWidth(0.2);
                        pdf.line(
                          textX,
                          baselineY + tableFontSize * 0.06,
                          textX + segment.width,
                          baselineY + tableFontSize * 0.06
                        );
                      }
                      if (segment.strike) {
                        pdf.setDrawColor(40, 40, 40);
                        pdf.setLineWidth(0.25);
                        pdf.line(
                          textX,
                          baselineY - tableFontSize * 0.10,
                          textX + segment.width,
                          baselineY - tableFontSize * 0.10
                        );
                      }

                      addLinkAnnotation(segment.href, textX, baselineY, segment.width, tableFontSize);
                      textX += segment.width;
                    }
                  });
                });

                yPosition += rowHeight;
              };

              const headerLayouts = headerRows.map((row) => {
                const lines = layoutRow(row, true);
                return { row, lines, height: rowHeightFor(lines) };
              });
              const headerHeight = headerLayouts.reduce(
                (total, item) => total + item.height,
                0
              );

              const drawHeader = () => {
                headerLayouts.forEach((item) =>
                  drawTableRow(item.row, item.lines, item.height, true)
                );
              };

              const bodyLayouts = bodyRows.map((row) => {
                const lines = layoutRow(row, false);
                return { row, lines, height: rowHeightFor(lines) };
              });

              // Keep the header with at least the first body row instead of
              // stranding the header at the bottom of a page.
              const firstBodyHeight = bodyLayouts[0]?.height ?? 0;
              if (
                headerLayouts.length > 0 &&
                yPosition + headerHeight + firstBodyHeight > contentBottom
              ) {
                checkPageBreak(headerHeight + firstBodyHeight);
              }

              if (headerLayouts.length > 0) drawHeader();

              bodyLayouts.forEach((item) => {
                if (yPosition + item.height > contentBottom && yPosition > settings.margins.top) {
                  pdf.addPage();
                  yPosition = settings.margins.top;
                  if (headerLayouts.length > 0) drawHeader();
                }
                drawTableRow(item.row, item.lines, item.height, false);
              });

              yPosition += 5;
            }
            break;
          }

          case 'div': {
            // Handle KaTeX display math (block equations)
            if (element.classList.contains('math-display') || 
                element.querySelector('.katex-display')) {
              checkPageBreak(lineHeight * 3);
              yPosition += 3;
              
              pdf.setFont(bodyPdfFont, 'italic');
              pdf.setFontSize(settings.fontSize.body - 1);
              pdf.setTextColor(80, 80, 80);
              
              // Center the placeholder
              const placeholderText = MATH_FALLBACK_TEXT;
              const textWidth = pdf.getTextWidth(placeholderText);
              const centerX = (pageWidth - textWidth) / 2;
              
              pdf.text(placeholderText, centerX, yPosition);
              pdf.setTextColor(0, 0, 0);
              
              yPosition += lineHeight * 2;
              break;
            }
            
            // For other divs, process children
            for (const child of Array.from(element.childNodes)) {
              processNode(child);
            }
            break;
          }

          case 'span': {
            // Handle KaTeX inline math - skip it
            if (element.classList.contains('math') ||
                element.querySelector('.katex')) {
              // Don't render anything for inline math
              break;
            }
            
            // For other spans, process children
            for (const child of Array.from(element.childNodes)) {
              processNode(child);
            }
            break;
          }

          default: {
            for (const child of Array.from(element.childNodes)) {
              processNode(child);
            }
            break;
          }
        }
      };

      // Start processing from the root
      for (const child of Array.from(tempDiv.childNodes)) {
        processNode(child);
      }

      for (const link of pendingPdfLinks) {
        if (link.url) {
          pdf.setPage(link.page);
          pdf.link(link.x, link.y, link.width, link.height, { url: link.url });
          continue;
        }
        if (!link.targetId) continue;

        const target = headingPositions.get(link.targetId);
        if (!target) continue;

        pdf.setPage(link.page);
        pdf.link(link.x, link.y, link.width, link.height, {
          pageNumber: target.page,
          top: target.top
        });
      }

      // Add running headers, footers, and page numbers (skipping cover page)
      renderPdfRunningChrome(pdf, {
        title: documentTitle,
        date: formattedDate,
        settings,
        fonts: { body: bodyPdfFont },
        unicode: bodyUnicode,
      });

      // Save the PDF
      return { pdf, fileName };

    } finally {
      // Clean up
      document.body.removeChild(tempDiv);
    }
  };

  const exportTextToPdf = async (
    htmlContent: string,
    fileName: string,
    settings: PdfSettings
  ) => {
    const { pdf, fileName: outputName } = await generateTextPdf(htmlContent, fileName, settings);
    const blob = await fixPdfFontCollectionsBlob(pdf.output('blob') as Blob);
    downloadBlob(blob, `${outputName}.pdf`);
  };

  const exportTextToPdfBlob = async (
    htmlContent: string,
    fileName: string,
    settings: PdfSettings
  ): Promise<Blob> => {
    const { pdf } = await generateTextPdf(htmlContent, fileName, settings);
    return fixPdfFontCollectionsBlob(pdf.output('blob') as Blob);
  };

  return { exportTextToPdf, exportTextToPdfBlob };
};
