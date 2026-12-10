export const PDF_TEMPLATE_TOKENS = [
  '{{title}}',
  '{{page}}',
  '{{totalPages}}',
  '{{date}}',
] as const;

export interface PdfTokenContext {
  title: string;
  page: number;
  totalPages: number;
  date: string;
}

const TOKEN_REGEX = /\{\{\s*(title|page|totalPages|date)\s*\}\}/g;

/**
 * Formats a date cleanly for PDF cover pages and `{{date}}` header/footer tokens.
 */
export function formatPdfDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function extractFirstHeadingFromHtml(htmlContent: string): string | null {
  if (!htmlContent.trim()) return null;

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(htmlContent, 'text/html');
    for (const h1 of doc.querySelectorAll('h1')) {
      const text = h1.textContent?.replace(/\s+/g, ' ').trim();
      if (text) return text;
    }
    return null;
  }

  const match = htmlContent.match(/<h1(?:\s[^>]*)?>([\s\S]*?)<\/h1>/i);
  if (!match) return null;
  const text = match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return text || null;
}

/**
 * Resolves the document title using explicit coverTitle override, first H1 in HTML, or filename fallback.
 */
export function resolveDocumentTitle(
  htmlContent: string,
  fallbackFileName: string,
  coverTitle?: string
): string {
  const explicitTitle = coverTitle?.trim();
  if (explicitTitle) {
    return explicitTitle;
  }

  const htmlHeading = extractFirstHeadingFromHtml(htmlContent);
  if (htmlHeading) {
    return htmlHeading;
  }

  const cleanedFileName = fallbackFileName
    .replace(/\.(md|markdown|html|htm)$/i, '')
    .trim();

  return cleanedFileName || 'Untitled Document';
}

/**
 * Replaces supported `{{title}}`, `{{page}}`, `{{totalPages}}`, and `{{date}}` template variables.
 */
export function resolvePdfTokens(template: string, context: PdfTokenContext): string {
  if (!template) return '';

  return template.replace(TOKEN_REGEX, (_match, key: keyof PdfTokenContext) => {
    switch (key) {
      case 'title':
        return context.title;
      case 'page':
        return String(context.page);
      case 'totalPages':
        return String(context.totalPages);
      case 'date':
        return context.date;
      default:
        return '';
    }
  });
}

/**
 * Normalizes text for jsPDF standard WinAnsi fonts while keeping common punctuation like `—`, `•`, and `©`.
 *
 * Pass `unicode = true` when an embedded Unicode-capable TTF font is active so
 * accented characters, em dashes, arrows, and technical symbols are preserved.
 */
export function sanitizePdfText(text: string, unicode = false): string {
  const cleaned = text
    .replace(/[\u{1F000}-\u{1FAFF}]/gu, '')
    .replace(/[\u{FE00}-\u{FE0F}]/gu, '')
    .replace(/[\u{E000}-\u{F8FF}]/gu, '')
    .replace(/[\u{200B}-\u{200D}\u{FEFF}]/gu, '');

  if (unicode) {
    return cleaned.replace(/\s+/g, ' ').trim();
  }

  return cleaned
    .replace(/[\u{2600}-\u{27BF}]/gu, '')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/↑/g, '^')
    .replace(/↓/g, 'v')
    .replace(/…/g, '...')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
