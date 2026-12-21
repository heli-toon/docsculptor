import type { PdfSettings } from '../types';
import { getTableCellAlignment } from './tableLayout';

export const EXPORT_LIST_MARKER_CLASS = 'docsculptor-export-list-marker';
export const EXPORT_CHECKBOX_CLASS = 'docsculptor-export-checkbox';

const UNORDERED_MARKERS = ['•', '◦', '▪'];

const directChildrenByTag = (element: Element, tagName: string): HTMLElement[] =>
  Array.from(element.children).filter(
    (child): child is HTMLElement => child.tagName.toLowerCase() === tagName
  );

/**
 * Number of list ancestors including `list` itself (1 for a top-level list).
 */
export const getListDepth = (list: Element): number => {
  let depth = 0;
  let current: Element | null = list;

  while (current) {
    const tag = current.tagName.toLowerCase();
    if (tag === 'ul' || tag === 'ol') depth += 1;
    current = current.parentElement;
  }

  return Math.max(1, depth);
};

const parseListNumber = (value: string | null): number | null => {
  if (value === null || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed !== 0 ? Math.trunc(parsed) : null;
};

/**
 * Resolves the display number for an `<li>` inside an `<ol>`, honouring both the
 * list's `start` attribute and per-item `value` attributes.
 */
export const getOrderedItemNumber = (list: Element, item: Element): number => {
  let value = parseListNumber(list.getAttribute('start')) ?? 1;

  for (const candidate of directChildrenByTag(list, 'li')) {
    const explicit = parseListNumber(candidate.getAttribute('value'));
    const resolved = explicit ?? value;

    if (candidate === item) return resolved;
    value = resolved + 1;
  }

  return value;
};

const createListMarker = (label: string): HTMLSpanElement => {
  const marker = document.createElement('span');
  marker.className = EXPORT_LIST_MARKER_CLASS;
  marker.setAttribute('aria-hidden', 'true');
  marker.textContent = label;
  marker.style.position = 'absolute';
  marker.style.left = '-1.55em';
  marker.style.top = '0';
  marker.style.width = '1.55em';
  marker.style.paddingRight = '0.25em';
  marker.style.boxSizing = 'border-box';
  marker.style.textAlign = 'right';
  marker.style.whiteSpace = 'nowrap';
  marker.style.lineHeight = 'inherit';
  marker.style.fontVariantNumeric = 'tabular-nums';
  return marker;
};

const createCheckboxMarker = (checked: boolean): HTMLSpanElement => {
  const box = document.createElement('span');
  box.className = EXPORT_CHECKBOX_CLASS;
  box.setAttribute('aria-hidden', 'true');
  box.textContent = checked ? '✓' : '';
  box.style.position = 'absolute';
  box.style.left = '0';
  box.style.top = '0.28em';
  box.style.display = 'block';
  box.style.width = '0.95em';
  box.style.height = '0.95em';
  box.style.lineHeight = '0.95em';
  box.style.fontSize = '0.78em';
  box.style.fontWeight = '700';
  box.style.textAlign = 'center';
  box.style.boxSizing = 'border-box';
  box.style.borderRadius = '0.2em';
  box.style.border = `1.5px solid ${checked ? '#2563eb' : '#9ca3af'}`;
  box.style.backgroundColor = checked ? '#2563eb' : '#ffffff';
  box.style.color = '#ffffff';
  return box;
};

/**
 * html2canvas does not paint CSS `::marker`, so image export injects real
 * marker elements for every list item. This keeps bullets, numbering, and
 * nested indentation visible in the rasterized PDF.
 */
export const applyImageExportListStyles = (root: ParentNode): void => {
  for (const list of Array.from(root.querySelectorAll('ul, ol'))) {
    const element = list as HTMLElement;
    const depth = getListDepth(list);
    const isTaskList = list.classList.contains('contains-task-list');
    element.style.listStyle = 'none';
    element.style.listStyleType = 'none';
    element.style.margin = isTaskList
      ? depth === 1
        ? '0.9em 0 1.3em'
        : '0.25em 0 0.35em'
      : depth === 1
        ? '0.9em 0 1.3em'
        : '0.3em 0 0.5em';
    element.style.paddingLeft = isTaskList
      ? depth === 1
        ? '0.35em'
        : '1.5em'
      : depth === 1
        ? '1.75em'
        : '1.5em';
  }

  for (const item of Array.from(root.querySelectorAll('li'))) {
    const element = item as HTMLElement;
    element.style.listStyle = 'none';
    element.style.listStyleType = 'none';
    element.style.position = 'relative';
    element.style.margin = '0.3em 0';

    const checkbox = directChildrenByTag(item, 'input').find(
      (child) => (child as HTMLInputElement).type === 'checkbox'
    ) as HTMLInputElement | undefined;

    if (checkbox) {
      const checked = checkbox.checked;
      checkbox.remove();
      element.style.paddingLeft = '1.65em';
      if (checked) element.style.color = '#6b7280';
      element.prepend(createCheckboxMarker(checked));
      continue;
    }

    const parentList = item.parentElement;
    if (!parentList || !['ul', 'ol'].includes(parentList.tagName.toLowerCase())) {
      continue;
    }

    const ordered = parentList.tagName.toLowerCase() === 'ol';
    const label = ordered
      ? `${getOrderedItemNumber(parentList, item)}.`
      : UNORDERED_MARKERS[(getListDepth(parentList) - 1) % UNORDERED_MARKERS.length];

    element.style.paddingLeft = '0.1em';
    element.prepend(createListMarker(label));
  }
};

/**
 * Styles tables for image export. Tables may break between rows, but rows are
 * kept intact, the header is marked as a repeating header group, and GFM
 * alignment is applied inline so html2canvas honours it.
 */
export const applyImageExportTableStyles = (root: ParentNode): void => {
  for (const table of Array.from(root.querySelectorAll('table'))) {
    const element = table as HTMLElement;
    element.style.width = '100%';
    element.style.borderCollapse = 'collapse';
    element.style.marginTop = '1.5em';
    element.style.marginBottom = '1.5em';
    element.style.pageBreakInside = 'auto';
    element.style.breakInside = 'auto';
  }

  for (const head of Array.from(root.querySelectorAll('thead'))) {
    const element = head as HTMLElement;
    element.style.display = 'table-header-group';
    element.style.borderBottom = '2px solid #d1d5db';
    element.style.pageBreakAfter = 'avoid';
    element.style.breakAfter = 'avoid';
  }

  for (const row of Array.from(root.querySelectorAll('tr'))) {
    const element = row as HTMLElement;
    element.style.pageBreakInside = 'avoid';
    element.style.breakInside = 'avoid';
  }

  for (const cell of Array.from(root.querySelectorAll('th'))) {
    const element = cell as HTMLElement;
    element.style.border = '2px solid #d1d5db';
    element.style.padding = '0.75rem';
    element.style.backgroundColor = '#f3f4f6';
    element.style.fontWeight = '600';
    element.style.textAlign = getTableCellAlignment(element);
  }

  for (const cell of Array.from(root.querySelectorAll('td'))) {
    const element = cell as HTMLElement;
    element.style.border = '1px solid #d1d5db';
    element.style.padding = '0.75rem';
    element.style.textAlign = getTableCellAlignment(element);
  }
};

interface HeadingMetrics {
  fontSize: number;
  fontWeight: string;
  marginTop: string;
  marginBottom: string;
  letterSpacing: string;
  borderBottom?: string;
  paddingBottom?: string;
}

const getHeadingMetrics = (level: number, settings: PdfSettings): HeadingMetrics => {
  const { headings } = settings.fontSize;
  const { body } = settings.fontSize;

  switch (level) {
    case 1:
      return {
        fontSize: headings,
        fontWeight: '700',
        marginTop: '2em',
        marginBottom: '0.8em',
        letterSpacing: '-0.025em',
        borderBottom: '1px solid #ccc',
        paddingBottom: '0.2em',
      };
    case 2:
      return {
        fontSize: headings * 0.88,
        fontWeight: '700',
        marginTop: '2em',
        marginBottom: '0.8em',
        letterSpacing: '-0.025em',
      };
    case 3:
      return {
        fontSize: headings * 0.78,
        fontWeight: '700',
        marginTop: '2em',
        marginBottom: '0.8em',
        letterSpacing: '-0.025em',
      };
    case 4:
      return {
        fontSize: Math.max(body * 1.2, headings * 0.68),
        fontWeight: '700',
        marginTop: '1.8em',
        marginBottom: '0.8em',
        letterSpacing: '-0.025em',
      };
    case 5:
      return {
        fontSize: Math.max(body * 1.08, headings * 0.6),
        fontWeight: '600',
        marginTop: '1.6em',
        marginBottom: '0.8em',
        letterSpacing: '-0.025em',
      };
    default:
      return {
        fontSize: Math.max(body, headings * 0.54),
        fontWeight: '600',
        marginTop: '1.4em',
        marginBottom: '0.8em',
        letterSpacing: '0',
      };
  }
};

/**
 * Applies per-level heading sizes plus blockquote, link, and code styling
 * inline so html2canvas rasterizes the same typography the preview shows.
 */
export const applyImageExportTypography = (
  root: ParentNode,
  settings: PdfSettings
): void => {
  for (const heading of Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6'))) {
    const element = heading as HTMLElement;
    const level = Number(element.tagName[1]);
    const metrics = getHeadingMetrics(level, settings);

    element.style.fontFamily = settings.fonts.headings;
    element.style.fontSize = `${metrics.fontSize}px`;
    element.style.fontWeight = metrics.fontWeight;
    element.style.lineHeight = '1.25';
    element.style.letterSpacing = metrics.letterSpacing;
    element.style.marginTop = metrics.marginTop;
    element.style.marginBottom = metrics.marginBottom;
    element.style.color = '#111827';
    if (metrics.borderBottom) element.style.borderBottom = metrics.borderBottom;
    if (metrics.paddingBottom) element.style.paddingBottom = metrics.paddingBottom;
    // Keep headings attached to the content that follows them and never split
    // a heading across a page boundary.
    element.style.breakAfter = 'avoid';
    element.style.pageBreakAfter = 'avoid';
    element.style.breakInside = 'avoid';
    element.style.pageBreakInside = 'avoid';
  }

  for (const textBlock of Array.from(root.querySelectorAll('p, li'))) {
    const element = textBlock as HTMLElement;
    element.style.orphans = '2';
    element.style.widows = '2';
  }

  for (const quote of Array.from(root.querySelectorAll('blockquote'))) {
    if (quote.classList.contains('docsculptor-callout')) continue;

    const element = quote as HTMLElement;
    element.style.margin = '1.6em 0';
    element.style.padding = '0.85em 1.15em';
    element.style.borderLeft = '4px solid #3b82f6';
    element.style.borderRadius = '0 0.5rem 0.5rem 0';
    element.style.backgroundColor = '#eff6ff';
    element.style.color = '#374151';
    element.style.fontStyle = 'normal';
    element.style.breakInside = 'avoid';
    element.style.pageBreakInside = 'avoid';
  }

  for (const anchor of Array.from(root.querySelectorAll('a'))) {
    const element = anchor as HTMLElement;
    const inFootnotes = anchor.closest('.footnotes') !== null;

    element.style.color = '#2563eb';
    element.style.fontWeight = inFootnotes ? '600' : '500';
    element.style.textDecoration = inFootnotes ? 'none' : 'underline';
    if (!inFootnotes) {
      element.style.textDecorationThickness = '1px';
      element.style.textUnderlineOffset = '2px';
    }
  }

  // html2canvas renders native CSS `text-decoration: line-through` near the top
  // of the line box (like an overline) for bundled web fonts. Paint an explicit
  // centered strike line so Image PDF matches the preview.
  for (const strike of Array.from(root.querySelectorAll('del, s, strike'))) {
    const element = strike as HTMLElement;
    element.style.textDecoration = 'none';
    element.style.backgroundImage = 'linear-gradient(currentColor, currentColor)';
    element.style.backgroundPosition = '0 56%';
    element.style.backgroundSize = '100% 1.25px';
    element.style.backgroundRepeat = 'no-repeat';
  }

  for (const code of Array.from(root.querySelectorAll('code'))) {
    const element = code as HTMLElement;
    element.style.fontFamily = settings.fonts.code;
    element.style.fontSize = `${settings.fontSize.code}px`;
    element.style.display = 'inline';

    if (code.closest('pre')) {
      element.style.margin = '0';
      element.style.padding = '0';
      element.style.border = '0';
      element.style.borderRadius = '0';
      element.style.backgroundColor = 'transparent';
      element.style.color = 'inherit';
      element.style.display = 'block';
      // html2canvas captures scrollbars, so long code must wrap inside the
      // printable width instead of relying on horizontal scrolling.
      element.style.whiteSpace = 'pre-wrap';
      element.style.overflowWrap = 'anywhere';
      element.style.wordBreak = 'break-word';
      element.style.maxWidth = '100%';
      element.style.boxSizing = 'border-box';
    } else {
      element.style.margin = '0';
      element.style.padding = '0.15em 0.35em';
      element.style.border = '1px solid #dbeafe';
      element.style.borderRadius = '0.3rem';
      element.style.backgroundColor = '#eff6ff';
      element.style.color = '#1e40af';
      element.style.whiteSpace = 'break-spaces';
      element.style.overflowWrap = 'anywhere';
      element.style.wordBreak = 'break-word';
    }
  }

  for (const pre of Array.from(root.querySelectorAll('pre'))) {
    const element = pre as HTMLElement;
    element.style.fontFamily = settings.fonts.code;
    element.style.fontSize = `${settings.fontSize.code}px`;
    element.style.margin = '1.5em 0';
    element.style.padding = '1em 1.15em';
    element.style.border = '1px solid #e2e8f0';
    element.style.borderRadius = '0.75rem';
    element.style.backgroundColor = '#f8fafc';
    element.style.lineHeight = '1.55';
    element.style.display = 'block';
    element.style.width = '100%';
    element.style.maxWidth = '100%';
    element.style.boxSizing = 'border-box';
    element.style.whiteSpace = 'pre-wrap';
    element.style.overflowWrap = 'anywhere';
    element.style.wordBreak = 'break-word';
    // Clipping instead of scrolling keeps captured PDFs free of scrollbars.
    element.style.overflow = 'hidden';
    element.style.overflowX = 'hidden';
    element.style.overflowY = 'hidden';
    element.style.setProperty('scrollbar-width', 'none');
    element.style.setProperty('-ms-overflow-style', 'none');
    element.style.breakInside = 'avoid';
    element.style.pageBreakInside = 'avoid';
  }
};
