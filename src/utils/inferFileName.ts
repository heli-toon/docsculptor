const DEFAULT_FALLBACK_NAME = 'pasted-content';
const MAX_BASE_NAME_LENGTH = 80;

const HTML_ENTITY_MAP: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const codePoint = Number.parseInt(entity.slice(2), 16);
      return Number.isNaN(codePoint) ? match : String.fromCodePoint(codePoint);
    }
    if (entity.startsWith('#')) {
      const codePoint = Number.parseInt(entity.slice(1), 10);
      return Number.isNaN(codePoint) ? match : String.fromCodePoint(codePoint);
    }
    return HTML_ENTITY_MAP[entity.toLowerCase()] ?? match;
  });
}

function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/?[a-zA-Z][^>]*>/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips inline Markdown and HTML formatting from a heading string
 * so it is suitable for use as a plain-text document title.
 */
export function stripInlineMarkdown(text: string): string {
  let result = text;

  // Replace Markdown images with their alt text (or empty string)
  result = result.replace(/!\[([^\]]*)\]\((?:[^()\s]+|\([^)]*\))*(?:\s+["'][^"']*["'])?\)/g, '$1');
  result = result.replace(/!\[([^\]]*)\]\[[^\]]*\]/g, '$1');

  // Replace Markdown links with their display text
  result = result.replace(/\[([^\]]+)\]\((?:[^()\s]+|\([^)]*\))*(?:\s+["'][^"']*["'])?\)/g, '$1');
  result = result.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');

  // Unwrap inline code spans (single or multiple backticks)
  result = result.replace(/(`+)([\s\S]*?)\1/g, '$2');

  // Strip inline HTML tags while keeping inner text
  result = result.replace(/<br\s*\/?>/gi, ' ').replace(/<\/?[a-zA-Z][^>]*>/g, '');

  // Strip emphasis, strong emphasis, and strikethrough markers
  for (let pass = 0; pass < 3; pass++) {
    const next = result
      .replace(/\*\*(\S(?:[\s\S]*?\S)?)\*\*/g, '$1')
      .replace(/\*(\S(?:[\s\S]*?\S)?)\*/g, '$1')
      .replace(/(^|[^\w])__(\S(?:[\s\S]*?\S)?)__(?=[^\w]|$)/g, '$1$2')
      .replace(/(^|[^\w])_(\S(?:[\s\S]*?\S)?)_(?=[^\w]|$)/g, '$1$2')
      .replace(/~~(\S(?:[\s\S]*?\S)?)~~/g, '$1');
    if (next === result) break;
    result = next;
  }

  // Unescape Markdown backslash escapes
  result = result.replace(/\\([\\`*_{}[\]()#+\-.!~<>|])/g, '$1');

  return decodeHtmlEntities(result).replace(/\s+/g, ' ').trim();
}

function isSetextCandidate(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^ {0,3}(?:-\s*){3,}$|^ {0,3}(?:\*\s*){3,}$|^ {0,3}(?:_\s*){3,}$/.test(line)) return false;
  if (/^ {0,3}#{1,6}(?:\s|$)/.test(line)) return false;
  if (/^ {0,3}>/.test(line)) return false;
  if (/^ {0,3}(?:`{3,}|~{3,})/.test(line)) return false;
  if (/^ {0,3}(?:[-*+]|\d+[.)])\s+/.test(line)) return false;
  return true;
}

function extractMarkdownTitle(content: string): string | null {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n?|\n/g, '\n');
  const lines = normalized.split('\n');

  let startIndex = 0;
  while (startIndex < lines.length && lines[startIndex].trim() === '') {
    startIndex++;
  }

  // Skip optional YAML frontmatter only when a closing delimiter exists
  if (startIndex < lines.length && /^---\s*$/.test(lines[startIndex])) {
    for (let j = startIndex + 1; j < lines.length; j++) {
      if (/^(?:---|\.\.\.)\s*$/.test(lines[j])) {
        startIndex = j + 1;
        while (startIndex < lines.length && lines[startIndex].trim() === '') {
          startIndex++;
        }
        break;
      }
    }
  }

  let fenceChar: string | null = null;
  let fenceLength = 0;

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];

    if (fenceChar === null) {
      const openBacktick = line.match(/^ {0,3}(`{3,})[^`]*$/);
      const openTilde = line.match(/^ {0,3}(~{3,})/);
      const fenceMatch = openBacktick ?? openTilde;
      if (fenceMatch) {
        fenceChar = fenceMatch[1][0];
        fenceLength = fenceMatch[1].length;
        continue;
      }
    } else {
      const closeMatch = line.match(/^ {0,3}(`+|~+)\s*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
        fenceChar = null;
        fenceLength = 0;
      }
      continue;
    }

    // ATX H1: `# Heading` (with optional trailing `#`s)
    const atxMatch = line.match(/^ {0,3}#(?!#)\s+(.+)$/);
    if (atxMatch) {
      const rawHeading = atxMatch[1].replace(/\s+#+\s*$/, '');
      const cleaned = stripInlineMarkdown(rawHeading);
      if (cleaned) return cleaned;
    }

    // Setext H1: `Heading\n===`
    if (i + 1 < lines.length && /^ {0,3}=+\s*$/.test(lines[i + 1]) && isSetextCandidate(line)) {
      const cleaned = stripInlineMarkdown(line);
      if (cleaned) return cleaned;
    }

    // Raw HTML `<h1>...</h1>` embedded in Markdown (e.g. centered README titles)
    if (/^ {0,3}<h1(?:\s|>)/i.test(line)) {
      const remaining = lines.slice(i).join('\n');
      const htmlH1Match = remaining.match(/^ {0,3}<h1(?:\s[^>]*)?>([\s\S]*?)<\/h1>/i);
      if (htmlH1Match) {
        const cleaned = stripHtmlTags(htmlH1Match[1]);
        if (cleaned) return cleaned;
      }
    }
  }

  return null;
}

function extractHtmlTitle(content: string): string | null {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(content, 'text/html');
    for (const h1 of doc.querySelectorAll('h1')) {
      const text = h1.textContent?.replace(/\s+/g, ' ').trim();
      if (text) return text;
    }
    const docTitle = doc.title.replace(/\s+/g, ' ').trim();
    if (docTitle) return docTitle;
    return null;
  }

  const withoutIgnored = content
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '');

  for (const match of withoutIgnored.matchAll(/<h1(?:\s[^>]*)?>([\s\S]*?)<\/h1>/gi)) {
    const text = stripHtmlTags(match[1]);
    if (text) return text;
  }

  const titleMatch = withoutIgnored.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i);
  if (titleMatch) {
    const text = stripHtmlTags(titleMatch[1]);
    if (text) return text;
  }

  return null;
}

/**
 * Extracts the first document title from Markdown (ATX/Setext H1) or HTML (`<h1>` / `<title>`).
 */
export function extractDocumentTitle(content: string, type: 'markdown' | 'html'): string | null {
  if (!content.trim()) return null;
  return type === 'markdown' ? extractMarkdownTitle(content) : extractHtmlTitle(content);
}

/**
 * Sanitizes a raw document title into a safe filename base (without extension).
 */
export function sanitizeFileBaseName(
  rawName: string,
  fallback = DEFAULT_FALLBACK_NAME,
  maxLength = MAX_BASE_NAME_LENGTH
): string {
  let cleaned = rawName
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[/\\:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '');

  if (cleaned.length > maxLength) {
    const sliced = cleaned.slice(0, maxLength);
    const lastSpace = sliced.lastIndexOf(' ');
    cleaned = (lastSpace >= Math.floor(maxLength * 0.6) ? sliced.slice(0, lastSpace) : sliced)
      .replace(/[.\s]+$/g, '');
  }

  if (!cleaned) return fallback;
  if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(cleaned)) {
    return `${cleaned}-doc`;
  }

  return cleaned;
}

/**
 * Infers a safe filename base (without extension) from pasted Markdown or HTML content.
 */
export function inferFileBaseName(content: string, type: 'markdown' | 'html'): string {
  const title = extractDocumentTitle(content, type);
  if (!title) return DEFAULT_FALLBACK_NAME;
  return sanitizeFileBaseName(title);
}

/**
 * Infers a safe filename with extension (`.md` or `.html`) from pasted content.
 */
export function inferFileName(content: string, type: 'markdown' | 'html'): string {
  const baseName = inferFileBaseName(content, type);
  return `${baseName}.${type === 'markdown' ? 'md' : 'html'}`;
}
