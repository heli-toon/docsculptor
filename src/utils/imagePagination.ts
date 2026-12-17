import { PAGE_BREAK_CLASS } from './pageBreak';


/** Selectors passed to html2pdf's targeted `avoid` option (no avoid-all). */
export const IMAGE_EXPORT_AVOID_SELECTORS = [
  'pre',
  'blockquote',
  '.docsculptor-callout',
  '.docsculptor-mermaid',
  'img',
  'tr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
];

const FORCED_BREAK_VALUES = new Set(['always', 'page', 'left', 'right']);
const AVOID_INSIDE_VALUES = new Set(['avoid', 'avoid-page']);
const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const AVOID_TAGS = new Set(['pre', 'blockquote', 'img', 'tr']);
const AVOID_SELECTORS = ['.docsculptor-callout', '.docsculptor-mermaid'];

const pageIndexOf = (position: number, pageHeight: number): number =>
  Math.floor(position / pageHeight);

const getHeight = (rect: DOMRect): number => {
  const fromMetrics = typeof rect.height === 'number' ? rect.height : rect.bottom - rect.top;
  return Number.isFinite(fromMetrics) ? Math.max(0, fromMetrics) : 0;
};

const remainingOnPage = (position: number, pageHeight: number): number => {
  const remainder = ((position % pageHeight) + pageHeight) % pageHeight;
  return remainder < 1 ? pageHeight : pageHeight - remainder;
};

const isAtPageTop = (position: number, pageHeight: number): boolean => {
  const remainder = ((position % pageHeight) + pageHeight) % pageHeight;
  return remainder < 1;
};

const readStyleValue = (
  element: Element,
  properties: Array<'breakBefore' | 'pageBreakBefore' | 'breakInside' | 'pageBreakInside'>
): string => {
  const html = element as HTMLElement;
  const inline = html.style;
  for (const property of properties) {
    const value = inline?.[property];
    if (value) return value.trim().toLowerCase();
  }

  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    try {
      const computed = window.getComputedStyle(element);
      for (const property of properties) {
        const value = computed?.[property];
        if (value) return value.trim().toLowerCase();
      }
    } catch {
      // Some test environments do not implement getComputedStyle for every node.
    }
  }

  return '';
};

/** True when html2pdf's CSS/legacy pagebreak mode will force a break here. */
export const hasForcedBreakBefore = (element: Element): boolean => {
  if (
    element.classList.contains(PAGE_BREAK_CLASS) ||
    element.classList.contains('html2pdf__page-break')
  ) {
    return true;
  }

  const value = readStyleValue(element, ['breakBefore', 'pageBreakBefore']);
  return FORCED_BREAK_VALUES.has(value);
};

/** True when html2pdf will avoid splitting this element when it fits on one page. */
export const avoidsBreakInside = (element: Element): boolean => {
  const tag = element.tagName.toLowerCase();
  if (AVOID_TAGS.has(tag)) return true;
  if (AVOID_SELECTORS.some((selector) => element.matches(selector))) return true;

  const value = readStyleValue(element, ['breakInside', 'pageBreakInside']);
  return AVOID_INSIDE_VALUES.has(value);
};

const getLineHeight = (element: Element): number => {
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    try {
      const computed = window.getComputedStyle(element);
      const lineHeight = Number.parseFloat(computed.lineHeight);
      if (Number.isFinite(lineHeight) && lineHeight > 0) return lineHeight;

      const fontSize = Number.parseFloat(computed.fontSize);
      if (Number.isFinite(fontSize) && fontSize > 0) return fontSize * 1.6;
    } catch {
      // Fall through to a conservative default.
    }
  }
  return 22;
};

const straddlesPage = (top: number, height: number, pageHeight: number): boolean => {
  if (height <= 0) return false;
  // html2pdf's avoid logic only moves elements that are at most one page tall.
  if (height > pageHeight + 0.5) return false;
  return pageIndexOf(top, pageHeight) !== pageIndexOf(top + height, pageHeight);
};

interface BlockMetrics {
  rect: DOMRect;
  top: number;
  bottom: number;
  height: number;
}

const getBlockMetrics = (element: Element, offset: number): BlockMetrics => {
  const rect = element.getBoundingClientRect();
  const height = getHeight(rect);
  const top = rect.top + offset;
  return { rect, top, bottom: top + height, height };
};

const isPageBreakMarker = (element: Element): boolean =>
  element.classList.contains(PAGE_BREAK_CLASS);

const findNextContent = (heading: Element, root: Element): Element | null => {
  let current: Element | null = heading;
  while (current && current !== root) {
    let sibling = current.nextElementSibling;
    while (sibling) {
      if (isPageBreakMarker(sibling)) return null;
      const tag = sibling.tagName.toLowerCase();
      if (tag !== 'script' && tag !== 'style') return sibling;
      sibling = sibling.nextElementSibling;
    }
    current = current.parentElement;
  }
  return null;
};

const isOrphanCandidate = (element: Element, root: Element): boolean => {
  const tag = element.tagName.toLowerCase();
  if (tag === 'p') {
    return !element.closest(
      'li, blockquote, .docsculptor-callout, .docsculptor-mermaid, td, th, pre'
    );
  }
  if (tag === 'li') {
    const parent = element.parentElement;
    if (!parent || (parent.tagName !== 'UL' && parent.tagName !== 'OL')) return false;
    // Nested lists are still controlled per item; an outer item that spans a
    // full page is allowed to split naturally.
    return element !== root;
  }
  return false;
};

const shouldMoveForOrphans = (
  element: Element,
  metrics: BlockMetrics,
  pageHeight: number
): boolean => {
  if (metrics.height <= 0 || metrics.height > pageHeight + 0.5) return false;
  if (!straddlesPage(metrics.top, metrics.height, pageHeight)) return false;

  const lineHeight = getLineHeight(element);
  const totalLines = Math.max(1, Math.round(metrics.height / lineHeight));
  if (totalLines <= 2) return true;

  const pageBottom = (pageIndexOf(metrics.top, pageHeight) + 1) * pageHeight;
  const spaceOnFirstPage = Math.max(0, pageBottom - metrics.top);
  const linesOnFirstPage = Math.floor((spaceOnFirstPage + 0.5) / lineHeight);
  const linesOnNextPage = totalLines - linesOnFirstPage;
  return linesOnFirstPage < 2 || linesOnNextPage < 2;
};

const predictForcedPad = (element: Element, offset: number, pageHeight: number): number => {
  if (!hasForcedBreakBefore(element)) return 0;
  const metrics = getBlockMetrics(element, offset);
  return remainingOnPage(metrics.top, pageHeight);
};

const predictNextStart = (
  next: Element,
  offset: number,
  pageHeight: number,
  root: Element
): number => {
  const metrics = getBlockMetrics(next, offset);

  const forcedPad = predictForcedPad(next, offset, pageHeight);
  if (forcedPad > 0) return metrics.top + forcedPad;

  const nextTag = next.tagName.toLowerCase();
  // A list's first item may be moved by orphan control; treat that as the
  // effective start of the list so its heading moves with it.
  if (nextTag === 'ul' || nextTag === 'ol') {
    const firstItem = next.querySelector(':scope > li');
    if (firstItem) {
      const itemMetrics = getBlockMetrics(firstItem, offset);
      if (
        isOrphanCandidate(firstItem, root) &&
        shouldMoveForOrphans(firstItem, itemMetrics, pageHeight) &&
        !isAtPageTop(itemMetrics.top, pageHeight)
      ) {
        return itemMetrics.top + remainingOnPage(itemMetrics.top, pageHeight);
      }
    }
  }

  if (
    !HEADING_TAGS.has(nextTag) &&
    avoidsBreakInside(next) &&
    straddlesPage(metrics.top, metrics.height, pageHeight)
  ) {
    return metrics.top + remainingOnPage(metrics.top, pageHeight);
  }

  if (
    isOrphanCandidate(next, root) &&
    shouldMoveForOrphans(next, metrics, pageHeight) &&
    !isAtPageTop(metrics.top, pageHeight)
  ) {
    return metrics.top + remainingOnPage(metrics.top, pageHeight);
  }

  return metrics.top;
};

const applyBreakBefore = (
  element: HTMLElement,
  metrics: BlockMetrics,
  pageHeight: number
): number => {
  if (isAtPageTop(metrics.top, pageHeight)) return 0;
  const pad = remainingOnPage(metrics.top, pageHeight);
  element.style.breakBefore = 'page';
  element.style.pageBreakBefore = 'always';
  return pad;
};

/**
 * Emulates and extends html2pdf's pagebreak pass for image export:
 * - keeps headings together with the first line/block that follows them,
 * - keeps short avoid-inside blocks (code, quotes, callouts, images) intact,
 * - applies orphan/widow control to paragraphs and list items while still
 *   allowing long lists, code blocks, and tables to split across pages.
 *
 * Elements are processed in document order while tracking the offset of pads
 * html2pdf will insert, so later decisions match the final captured layout.
 */
export const applyImageExportPagination = (
  root: ParentNode,
  pageHeightPx: number
): void => {
  if (!Number.isFinite(pageHeightPx) || pageHeightPx <= 0) return;
  if (!root || typeof (root as Element).querySelectorAll !== 'function') return;

  const rootElement = root as Element;
  const pageHeight = pageHeightPx;
  const elements = Array.from(rootElement.querySelectorAll('*'));
  let offset = 0;

  for (const rawElement of elements) {
    const element = rawElement as HTMLElement;
    const tag = element.tagName.toLowerCase();
    const metrics = getBlockMetrics(element, offset);

    let top = metrics.top;
    let bottom = metrics.bottom;
    const height = metrics.height;
    let hasForcedBreak = false;

    if (hasForcedBreakBefore(element)) {
      const pad = remainingOnPage(top, pageHeight);
      offset += pad;
      top += pad;
      bottom += pad;
      hasForcedBreak = true;
    }

    if (HEADING_TAGS.has(tag)) {
      if (!hasForcedBreak) {
        const headingStraddles = straddlesPage(top, height, pageHeight);
        const next = findNextContent(element, rootElement);
        let needsBreak = headingStraddles;

        if (!needsBreak && next) {
          const nextTop = predictNextStart(next, offset, pageHeight, rootElement);
          const headingPage = pageIndexOf(top, pageHeight);
          const nextPage = pageIndexOf(nextTop, pageHeight);
          if (nextPage > headingPage) {
            needsBreak = true;
          } else if (nextPage === headingPage) {
            const pageBottom = (headingPage + 1) * pageHeight;
            const nextRect = next.getBoundingClientRect();
            const nextHeight = getHeight(nextRect);
            const firstLine = Math.min(
              nextHeight > 0 ? nextHeight : getLineHeight(next),
              getLineHeight(next)
            );
            if (nextTop + firstLine > pageBottom + 0.5) needsBreak = true;
          }
        }

        if (needsBreak) {
          const headingMetrics: BlockMetrics = {
            rect: metrics.rect,
            top,
            height,
            bottom,
          };
          const pad = applyBreakBefore(element, headingMetrics, pageHeight);
          offset += pad;
          top += pad;
          bottom += pad;
          hasForcedBreak = pad > 0;
        }
      }
      continue;
    }

    if (!hasForcedBreak && avoidsBreakInside(element)) {
      if (straddlesPage(top, height, pageHeight)) {
        const pad = remainingOnPage(top, pageHeight);
        offset += pad;
        top += pad;
        bottom += pad;
        hasForcedBreak = true;
      }
    }

    if (!hasForcedBreak && isOrphanCandidate(element, rootElement)) {
      const blockMetrics: BlockMetrics = { rect: metrics.rect, top, bottom, height };
      if (shouldMoveForOrphans(element, blockMetrics, pageHeight)) {
        const pad = applyBreakBefore(element, blockMetrics, pageHeight);
        offset += pad;
      }
    }
  }
};
