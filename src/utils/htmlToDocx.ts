import type * as Docx from 'docx';
import { CALLOUT_STYLES, getCalloutType } from '../constants/callouts';
import { getPageDimensionsMm } from '../constants/pageDimensions';
import type { PdfSettings } from '../types';
import { PAGE_BREAK_CLASS } from './pageBreak';
import { resolveDocumentTitle } from './pdfTokens';
import { sanitizeHtml } from './sanitizeHtml';

type DocxApi = typeof import('docx');
type DocxBlock = Docx.Paragraph | Docx.Table;
type DocxInline = Docx.TextRun | Docx.ExternalHyperlink;

interface RunStyle {
  bold?: boolean;
  italics?: boolean;
  strike?: boolean;
  underline?: boolean;
  superScript?: boolean;
  subScript?: boolean;
  code?: boolean;
  font?: string;
  size?: number;
  color?: string;
}

interface BlockOptions {
  indentLeft?: number;
  italic?: boolean;
  shading?: string;
}

interface DocxContext {
  docx: DocxApi;
  settings: PdfSettings;
  bodyFont: string;
  headingFont: string;
  codeFont: string;
  bodySize: number;
  codeSize: number;
}

const BLOCK_TAGS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'div',
  'dl',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'table',
  'ul',
]);

const HEADING_LEVELS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;

function firstFontFamily(stack: string, fallback: string): string {
  const first = stack
    .split(',')[0]
    .replace(/["']/g, '')
    .trim();

  if (!first || first === 'system-ui' || first === 'ui-sans-serif') {
    return fallback;
  }

  if (first === 'Monaco') return 'Courier New';

  return first;
}

function toHalfPoints(px: number): number {
  return Math.max(2, Math.round(px * 1.5));
}

function headingSize(ctx: DocxContext, level: number): number {
  const size = Math.max(
    ctx.settings.fontSize.headings - (level - 1) * 3,
    ctx.settings.fontSize.body + 2
  );
  return toHalfPoints(size);
}

function createTextRun(
  ctx: DocxContext,
  text: string,
  style: RunStyle
): Docx.TextRun {
  return new ctx.docx.TextRun({
    text,
    bold: style.bold,
    italics: style.italics,
    strike: style.strike,
    underline: style.underline ? {} : undefined,
    superScript: style.superScript,
    subScript: style.subScript,
    font: style.font ?? (style.code ? ctx.codeFont : ctx.bodyFont),
    size: style.size ?? (style.code ? ctx.codeSize : ctx.bodySize),
    color: style.color,
    shading: style.code
      ? { type: ctx.docx.ShadingType.CLEAR, fill: 'EFF6FF' }
      : undefined,
  });
}

function collectInlineRuns(
  node: Node,
  ctx: DocxContext,
  style: RunStyle = {}
): DocxInline[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.nodeValue ?? '').replace(/\s+/g, ' ');
    if (!text) return [];
    return [createTextRun(ctx, text, style)];
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return [];

  const element = node as Element;
  const tag = element.tagName.toLowerCase();
  const collectChildren = (nextStyle: RunStyle): DocxInline[] =>
    Array.from(element.childNodes).flatMap((child) =>
      collectInlineRuns(child, ctx, nextStyle)
    );

  if (element.classList.contains('katex') || element.closest('.katex')) {
    return [createTextRun(ctx, '[equation]', { ...style, italics: true, color: '6B7280' })];
  }

  switch (tag) {
    case 'br':
      return [new ctx.docx.TextRun({ break: 1 })];
    case 'strong':
    case 'b':
      return collectChildren({ ...style, bold: true });
    case 'em':
    case 'i':
      return collectChildren({ ...style, italics: true });
    case 'del':
    case 's':
    case 'strike':
      return collectChildren({ ...style, strike: true });
    case 'u':
      return collectChildren({ ...style, underline: true });
    case 'sup':
      return collectChildren({ ...style, superScript: true });
    case 'sub':
      return collectChildren({ ...style, subScript: true });
    case 'code': {
      const text = element.textContent ?? '';
      if (!text) return [];
      return [createTextRun(ctx, text, { ...style, code: true })];
    }
    case 'a': {
      const href = element.getAttribute('href') ?? '';
      const inner = Array.from(element.childNodes).flatMap((child) =>
        collectInlineRuns(child, ctx, {
          ...style,
          color: '2563EB',
          underline: true,
        })
      );

      if (/^(?:https?:|mailto:)/i.test(href) && inner.length > 0) {
        return [
          new ctx.docx.ExternalHyperlink({
            link: href,
            children: inner.filter((run): run is Docx.TextRun => run instanceof ctx.docx.TextRun),
          }),
        ];
      }

      return inner;
    }
    case 'img': {
      const alt = element.getAttribute('alt') ?? 'Image';
      return [createTextRun(ctx, `[${alt}]`, { ...style, italics: true, color: '6B7280' })];
    }
    case 'span':
      if (element.classList.contains('math')) {
        return [createTextRun(ctx, '[equation]', { ...style, italics: true, color: '6B7280' })];
      }
      return Array.from(element.childNodes).flatMap((child) =>
        collectInlineRuns(child, ctx, style)
      );
    default:
      return Array.from(element.childNodes).flatMap((child) =>
        collectInlineRuns(child, ctx, style)
      );
  }
}

function paragraphFromElement(
  element: Element,
  ctx: DocxContext,
  style: RunStyle,
  options: BlockOptions = {},
  extra: Partial<Docx.IParagraphOptions> = {}
): Docx.Paragraph {
  const runs = Array.from(element.childNodes).flatMap((child) =>
    collectInlineRuns(child, ctx, style)
  );

  return new ctx.docx.Paragraph({
    children: runs.length > 0 ? runs : [createTextRun(ctx, '', style)],
    indent: options.indentLeft ? { left: options.indentLeft } : undefined,
    shading: options.shading
      ? { type: ctx.docx.ShadingType.CLEAR, fill: options.shading }
      : undefined,
    ...extra,
  });
}

function createListParagraph(
  runs: DocxInline[],
  ctx: DocxContext,
  ordered: boolean,
  number: number,
  depth: number,
  options: BlockOptions
): Docx.Paragraph {
  const textPrefix = ordered
    ? createTextRun(ctx, `${number}. `, { bold: false })
    : undefined;

  return new ctx.docx.Paragraph({
    children: textPrefix ? [textPrefix, ...runs] : runs,
    ...(ordered
      ? { indent: { left: 360 * (depth + 1), hanging: 240 } }
      : { bullet: { level: Math.min(depth, 8) } }),
    shading: options.shading
      ? { type: ctx.docx.ShadingType.CLEAR, fill: options.shading }
      : undefined,
  });
}

function appendList(
  list: Element,
  ctx: DocxContext,
  blocks: DocxBlock[],
  depth: number,
  options: BlockOptions
): void {
  const ordered = list.tagName.toLowerCase() === 'ol';
  const start = Number(list.getAttribute('start') || 1);
  const items = Array.from(list.children).filter(
    (child): child is HTMLLIElement => child.tagName.toLowerCase() === 'li'
  );

  items.forEach((item, index) => {
    const ownContent = item.cloneNode(true) as Element;
    ownContent
      .querySelectorAll('ul, ol, .data-footnote-backref')
      .forEach((nested) => nested.remove());

    const runs = Array.from(ownContent.childNodes).flatMap((child) =>
      collectInlineRuns(child, ctx)
    );

    if (runs.length > 0) {
      blocks.push(
        createListParagraph(
          runs,
          ctx,
          ordered,
          start + index,
          depth,
          {
            ...options,
            indentLeft: options.indentLeft ? options.indentLeft + 360 * depth : undefined,
          }
        )
      );
    }

    Array.from(item.children)
      .filter((child) => ['ul', 'ol'].includes(child.tagName.toLowerCase()))
      .forEach((nested) => appendList(nested, ctx, blocks, depth + 1, options));
  });
}

function appendTable(table: Element, ctx: DocxContext, blocks: DocxBlock[]): void {
  const rows = Array.from(table.querySelectorAll('tr'));
  if (rows.length === 0) return;

  const docxRows = rows.map((row) => {
    const cells = Array.from(row.children).filter((cell) =>
      ['td', 'th'].includes(cell.tagName.toLowerCase())
    );

    return new ctx.docx.TableRow({
      children: cells.map((cell) => {
        const isHeader = cell.tagName.toLowerCase() === 'th';
        const runs = Array.from(cell.childNodes).flatMap((child) =>
          collectInlineRuns(child, ctx, { bold: isHeader })
        );

        return new ctx.docx.TableCell({
          children: [
            new ctx.docx.Paragraph({
              children: runs.length > 0 ? runs : [createTextRun(ctx, '', {})],
              spacing: { before: 40, after: 40 },
            }),
          ],
          shading: isHeader
            ? { type: ctx.docx.ShadingType.CLEAR, fill: 'F3F4F6' }
            : undefined,
        });
      }),
    });
  });

  blocks.push(
    new ctx.docx.Table({
      rows: docxRows,
      width: { size: 100, type: ctx.docx.WidthType.PERCENTAGE },
    })
  );
}

function appendBlocks(
  parent: ParentNode,
  ctx: DocxContext,
  blocks: DocxBlock[],
  options: BlockOptions = {}
): void {
  for (const node of Array.from(parent.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.nodeValue ?? '').trim();
      if (text) {
        blocks.push(
          new ctx.docx.Paragraph({
            children: [createTextRun(ctx, text, { italics: options.italic })],
            indent: options.indentLeft ? { left: options.indentLeft } : undefined,
            shading: options.shading
              ? { type: ctx.docx.ShadingType.CLEAR, fill: options.shading }
              : undefined,
          })
        );
      }
      continue;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) continue;

    const element = node as Element;
    const tag = element.tagName.toLowerCase();

    if (element.classList.contains(PAGE_BREAK_CLASS)) {
      blocks.push(
        new ctx.docx.Paragraph({
          children: [new ctx.docx.PageBreak()],
        })
      );
      continue;
    }

    if (element.classList.contains('katex') || element.closest('.katex')) {
      continue;
    }

    if (element.classList.contains('docsculptor-mermaid') || tag === 'svg') {
      blocks.push(
        new ctx.docx.Paragraph({
          children: [
            createTextRun(ctx, '[Mermaid diagram — rendered in PDF export]', {
              italics: true,
              color: '6B7280',
            }),
          ],
        })
      );
      continue;
    }

    if (HEADING_LEVELS.includes(tag as (typeof HEADING_LEVELS)[number])) {
      const level = Number(tag[1]);
      const headingLevel = [
        ctx.docx.HeadingLevel.HEADING_1,
        ctx.docx.HeadingLevel.HEADING_2,
        ctx.docx.HeadingLevel.HEADING_3,
        ctx.docx.HeadingLevel.HEADING_4,
        ctx.docx.HeadingLevel.HEADING_5,
        ctx.docx.HeadingLevel.HEADING_6,
      ][level - 1];

      blocks.push(
        paragraphFromElement(
          element,
          ctx,
          {
            bold: true,
            font: ctx.headingFont,
            size: headingSize(ctx, level),
          },
          options,
          {
            heading: headingLevel,
            spacing: { before: 280, after: 140 },
            keepNext: true,
          }
        )
      );
      continue;
    }

    switch (tag) {
      case 'p':
        blocks.push(
          paragraphFromElement(
            element,
            ctx,
            { italics: options.italic },
            options,
            { spacing: { after: 160 } }
          )
        );
        break;

      case 'ul':
      case 'ol':
        appendList(element, ctx, blocks, 0, options);
        break;

      case 'pre': {
        const isMermaid = element.querySelector('code.language-mermaid') !== null;
        const source = element.textContent ?? '';

        if (isMermaid) {
          blocks.push(
            new ctx.docx.Paragraph({
              children: [
                createTextRun(ctx, 'Mermaid Diagram', { bold: true }),
                new ctx.docx.TextRun({ break: 1 }),
                createTextRun(ctx, 'Rendered diagram available in PDF export.', {
                  italics: true,
                  color: '6B7280',
                }),
              ],
            })
          );
        }

        const lines = source.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
        blocks.push(
          new ctx.docx.Paragraph({
            children: lines.flatMap((line, index) => [
              ...(index > 0 ? [new ctx.docx.TextRun({ break: 1 })] : []),
              createTextRun(ctx, line || ' ', {
                code: true,
                font: ctx.codeFont,
                size: ctx.codeSize,
              }),
            ]),
            shading: { type: ctx.docx.ShadingType.CLEAR, fill: 'F6F8FA' },
            spacing: { before: 160, after: 200 },
            indent: { left: 200, right: 200 },
          })
        );
        break;
      }

      case 'blockquote': {
        const calloutType = getCalloutType(element.className);
        if (calloutType) {
          const palette = CALLOUT_STYLES[calloutType];
          const titleElement = element.querySelector('.docsculptor-callout-title');
          const label = titleElement?.textContent?.trim() || palette.label;

          blocks.push(
            new ctx.docx.Paragraph({
              children: [
                createTextRun(ctx, label.toUpperCase(), {
                  bold: true,
                  color: palette.accent.replace('#', ''),
                  font: ctx.headingFont,
                }),
              ],
              spacing: { before: 200, after: 60 },
              indent: { left: 240 },
              shading: { type: ctx.docx.ShadingType.CLEAR, fill: palette.background.replace('#', '') },
            })
          );

          Array.from(element.children)
            .filter((child) => !child.classList.contains('docsculptor-callout-title'))
            .forEach((child) => {
              const wrapper = document.createElement('div');
              wrapper.appendChild(child.cloneNode(true));
              appendBlocks(wrapper, ctx, blocks, {
                indentLeft: 240,
                shading: palette.background.replace('#', ''),
              });
            });

          break;
        }

        blocks.push(
          paragraphFromElement(
            element,
            ctx,
            { italics: true, color: '374151' },
            { ...options, indentLeft: options.indentLeft ?? 240 },
            {
              border: {
                left: {
                  style: ctx.docx.BorderStyle.SINGLE,
                  size: 18,
                  color: '93C5FD',
                  space: 8,
                },
              },
              spacing: { before: 160, after: 160 },
            }
          )
        );
        break;
      }

      case 'hr':
        blocks.push(
          new ctx.docx.Paragraph({
            border: {
              bottom: {
                style: ctx.docx.BorderStyle.SINGLE,
                size: 8,
                color: 'D1D5DB',
                space: 1,
              },
            },
            spacing: { before: 200, after: 200 },
          })
        );
        break;

      case 'table':
        appendTable(element, ctx, blocks);
        break;

      case 'div': {
        if (
          element.classList.contains('math-display') ||
          element.querySelector('.katex-display')
        ) {
          blocks.push(
            new ctx.docx.Paragraph({
              children: [
                createTextRun(ctx, '[Mathematical equation — rendered in PDF export]', {
                  italics: true,
                  color: '6B7280',
                }),
              ],
              alignment: ctx.docx.AlignmentType.CENTER,
              spacing: { before: 160, after: 160 },
            })
          );
          break;
        }

        appendBlocks(element, ctx, blocks, options);
        break;
      }

      case 'section': {
        if (element.classList.contains('footnotes')) {
          blocks.push(
            new ctx.docx.Paragraph({
              children: [createTextRun(ctx, 'Footnotes', { bold: true, color: '4B5563' })],
              spacing: { before: 240, after: 100 },
              border: {
                top: {
                  style: ctx.docx.BorderStyle.SINGLE,
                  size: 6,
                  color: 'D1D5DB',
                  space: 8,
                },
              },
            })
          );
          const list = element.querySelector('ol');
          if (list) appendList(list, ctx, blocks, 0, {});
          break;
        }
        appendBlocks(element, ctx, blocks, options);
        break;
      }

      case 'img': {
        const alt = element.getAttribute('alt') ?? 'Image';
        blocks.push(
          new ctx.docx.Paragraph({
            children: [createTextRun(ctx, `[${alt}]`, { italics: true, color: '6B7280' })],
            alignment: ctx.docx.AlignmentType.CENTER,
          })
        );
        break;
      }

      case 'br':
        break;

      default: {
        if (BLOCK_TAGS.has(tag)) {
          appendBlocks(element, ctx, blocks, options);
        } else {
          const runs = Array.from(element.childNodes).flatMap((child) =>
            collectInlineRuns(child, ctx, { italics: options.italic })
          );
          if (runs.length > 0) {
            blocks.push(
              new ctx.docx.Paragraph({
                children: runs,
                indent: options.indentLeft ? { left: options.indentLeft } : undefined,
                shading: options.shading
                  ? { type: ctx.docx.ShadingType.CLEAR, fill: options.shading }
                  : undefined,
              })
            );
          }
        }
        break;
      }
    }
  }
}

/**
 * Converts rendered document HTML into an Office-compatible `.docx` blob.
 * The `docx` package is loaded lazily to keep the main bundle lean.
 */
export async function generateDocxBlob(
  htmlContent: string,
  fileName: string,
  settings: PdfSettings
): Promise<Blob> {
  const docx = await import('docx');
  const { width, height } = getPageDimensionsMm(settings.pageFormat, settings.orientation);

  const ctx: DocxContext = {
    docx,
    settings,
    bodyFont: firstFontFamily(settings.fonts.body, 'Calibri'),
    headingFont: firstFontFamily(settings.fonts.headings, 'Calibri'),
    codeFont: firstFontFamily(settings.fonts.code, 'Courier New'),
    bodySize: toHalfPoints(settings.fontSize.body),
    codeSize: toHalfPoints(settings.fontSize.code),
  };

  const container = document.createElement('div');
  container.innerHTML = sanitizeHtml(htmlContent);

  const blocks: DocxBlock[] = [];
  const title = resolveDocumentTitle(htmlContent, fileName, settings.coverTitle);

  if (settings.includeCoverPage) {
    blocks.push(
      new docx.Paragraph({
        children: [createTextRun(ctx, title, { bold: true, font: ctx.headingFont, size: toHalfPoints(settings.fontSize.headings * 1.6) })],
        alignment: docx.AlignmentType.CENTER,
        spacing: { before: 2800, after: 240 },
      })
    );

    if (settings.coverSubtitle?.trim()) {
      blocks.push(
        new docx.Paragraph({
          children: [createTextRun(ctx, settings.coverSubtitle.trim(), { size: toHalfPoints(settings.fontSize.body * 1.2), color: '4B5563' })],
          alignment: docx.AlignmentType.CENTER,
          spacing: { after: 160 },
        })
      );
    }

    if (settings.coverAuthor?.trim()) {
      blocks.push(
        new docx.Paragraph({
          children: [createTextRun(ctx, settings.coverAuthor.trim(), { color: '6B7280' })],
          alignment: docx.AlignmentType.CENTER,
          spacing: { after: 160 },
        })
      );
    }

    blocks.push(
      new docx.Paragraph({
        children: [new docx.PageBreak()],
      })
    );
  }

  appendBlocks(container, ctx, blocks);

  if (blocks.length === 0) {
    blocks.push(new docx.Paragraph({ children: [createTextRun(ctx, 'No content', {})] }));
  }

  const wordDocument = new docx.Document({
    styles: {
      default: {
        document: {
          run: {
            font: ctx.bodyFont,
            size: ctx.bodySize,
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: Math.round(docx.convertMillimetersToTwip(width)),
              height: Math.round(docx.convertMillimetersToTwip(height)),
              orientation:
                settings.orientation === 'landscape'
                  ? docx.PageOrientation.LANDSCAPE
                  : docx.PageOrientation.PORTRAIT,
            },
            margin: {
              top: docx.convertMillimetersToTwip(settings.margins.top),
              right: docx.convertMillimetersToTwip(settings.margins.right),
              bottom: docx.convertMillimetersToTwip(settings.margins.bottom),
              left: docx.convertMillimetersToTwip(settings.margins.left),
            },
          },
        },
        children: blocks,
      },
    ],
  });

  return docx.Packer.toBlob(wordDocument);
}
