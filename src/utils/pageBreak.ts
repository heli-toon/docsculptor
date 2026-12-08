export const PAGE_BREAK_CLASS = 'docsculptor-page-break';

export const PAGE_BREAK_HTML = `<div class="${PAGE_BREAK_CLASS}" role="separator" aria-label="Page break"></div>`;

const PAGE_BREAK_COMMENT_REGEX = /^\s*<!--\s*page-?break\s*-->\s*$/i;
const NEWPAGE_LINE_REGEX = /^\s*\\newpage\s*$/i;
const HTML_PAGE_BREAK_COMMENT_GLOBAL_REGEX = /<!--\s*page-?break\s*-->/gi;

interface MdastNode {
  type: string;
  value?: string;
  children?: MdastNode[];
}

function isPageBreakHtmlNode(node: MdastNode): boolean {
  return node.type === 'html' && typeof node.value === 'string' && PAGE_BREAK_COMMENT_REGEX.test(node.value);
}

function isNewpageTextNode(node: MdastNode): boolean {
  return node.type === 'text' && typeof node.value === 'string' && NEWPAGE_LINE_REGEX.test(node.value);
}

function makePageBreakHtmlNode(): MdastNode {
  return {
    type: 'html',
    value: PAGE_BREAK_HTML,
  };
}

function trimEdgeBreaks(nodes: MdastNode[]): MdastNode[] {
  let start = 0;
  let end = nodes.length;

  while (start < end) {
    const node = nodes[start];
    if (node.type === 'break' || (node.type === 'text' && !node.value?.trim())) {
      start++;
    } else {
      break;
    }
  }

  while (end > start) {
    const node = nodes[end - 1];
    if (node.type === 'break' || (node.type === 'text' && !node.value?.trim())) {
      end--;
    } else {
      break;
    }
  }

  return nodes.slice(start, end);
}

function splitParagraphOnPageBreaks(paragraph: MdastNode): MdastNode[] {
  const children = paragraph.children ?? [];
  const hasMarker = children.some(
    (child) =>
      isPageBreakHtmlNode(child) ||
      isNewpageTextNode(child) ||
      (child.type === 'text' &&
        typeof child.value === 'string' &&
        child.value.split('\n').some((line) => NEWPAGE_LINE_REGEX.test(line)))
  );

  if (!hasMarker) {
    return [paragraph];
  }

  // Expand multiline text nodes containing \newpage lines into separate segments
  const expanded: MdastNode[] = [];
  for (const child of children) {
    if (child.type === 'text' && typeof child.value === 'string' && child.value.includes('\n')) {
      const lines = child.value.split('\n');
      lines.forEach((line, index) => {
        if (NEWPAGE_LINE_REGEX.test(line)) {
          expanded.push({ type: 'text', value: '\\newpage' });
        } else {
          if (line.length > 0) {
            expanded.push({ type: 'text', value: line });
          }
          if (index < lines.length - 1 && !NEWPAGE_LINE_REGEX.test(lines[index + 1])) {
            expanded.push({ type: 'text', value: '\n' });
          }
        }
      });
    } else {
      expanded.push(child);
    }
  }

  const output: MdastNode[] = [];
  let buffer: MdastNode[] = [];

  const flushParagraph = () => {
    const trimmed = trimEdgeBreaks(buffer);
    buffer = [];
    if (trimmed.length > 0) {
      output.push({
        ...paragraph,
        children: trimmed,
      });
    }
  };

  for (const child of expanded) {
    if (isPageBreakHtmlNode(child) || isNewpageTextNode(child)) {
      flushParagraph();
      output.push(makePageBreakHtmlNode());
    } else {
      buffer.push(child);
    }
  }

  flushParagraph();
  return output;
}

function transformChildren(children: MdastNode[]): MdastNode[] {
  const nextChildren: MdastNode[] = [];

  for (const child of children) {
    if (isPageBreakHtmlNode(child)) {
      nextChildren.push(makePageBreakHtmlNode());
      continue;
    }

    if (child.type === 'paragraph') {
      nextChildren.push(...splitParagraphOnPageBreaks(child));
      continue;
    }

    if (Array.isArray(child.children) && child.type !== 'code' && child.type !== 'inlineCode') {
      nextChildren.push({
        ...child,
        children: transformChildren(child.children),
      });
      continue;
    }

    nextChildren.push(child);
  }

  return nextChildren;
}

/**
 * Remark plugin that transforms `<!-- pagebreak -->` comments and `\newpage`
 * lines into safe page-break marker elements while leaving code blocks untouched.
 */
export function remarkPageBreak() {
  return (tree: MdastNode) => {
    if (Array.isArray(tree.children)) {
      tree.children = transformChildren(tree.children);
    }
  };
}

/**
 * Replaces `<!-- pagebreak -->` comments in raw HTML input outside of
 * `<pre>`, `<code>`, `<script>`, `<style>`, and `<textarea>` blocks.
 */
export function replaceHtmlPageBreaks(html: string): string {
  if (!html) return html;

  const segments = html.split(/(<(?:pre|code|script|style|textarea)\b[^>]*>[\s\S]*?<\/(?:pre|code|script|style|textarea)>)/gi);
  return segments
    .map((segment, index) =>
      index % 2 === 1
        ? segment
        : segment.replace(HTML_PAGE_BREAK_COMMENT_GLOBAL_REGEX, PAGE_BREAK_HTML)
    )
    .join('');
}

/**
 * Checks whether a DOM element represents an explicit manual page break.
 */
export function isPageBreakElement(element: Element): boolean {
  if (element.classList.contains(PAGE_BREAK_CLASS) || element.classList.contains('html2pdf__page-break')) {
    return true;
  }

  if (element instanceof HTMLElement) {
    const breakBefore = element.style.breakBefore || element.style.pageBreakBefore;
    if (breakBefore === 'page' || breakBefore === 'always') {
      return true;
    }
  }

  return false;
}
