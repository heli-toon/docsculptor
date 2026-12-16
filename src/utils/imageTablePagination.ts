import { computeTableRowChunks } from './tableLayout';

const getMarginTop = (element: Element): number => {
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return 0;
  }

  const margin = Number.parseFloat(window.getComputedStyle(element).marginTop);
  return Number.isFinite(margin) ? margin : 0;
};

const isAtPageBoundary = (offset: number, pageHeightPx: number): boolean => {
  if (pageHeightPx <= 0) return false;
  const remainder = offset % pageHeightPx;
  return remainder < 1 || pageHeightPx - remainder < 1;
};

const createContinuationTable = (
  table: HTMLTableElement,
  thead: HTMLTableSectionElement | null,
  rows: HTMLTableRowElement[],
  anchor: Element,
  pageHeightPx: number
): HTMLTableElement => {
  const clone = table.cloneNode(false) as HTMLTableElement;

  for (const child of Array.from(table.children)) {
    const tag = child.tagName.toLowerCase();
    if (tag === 'caption' || tag === 'colgroup') {
      clone.appendChild(child.cloneNode(true));
    }
  }

  if (thead) clone.appendChild(thead.cloneNode(true));

  const tbody = document.createElement('tbody');
  for (const row of rows) tbody.appendChild(row);
  clone.appendChild(tbody);

  const anchorBottom = anchor.getBoundingClientRect().bottom;
  if (isAtPageBoundary(anchorBottom, pageHeightPx)) {
    clone.style.breakBefore = 'auto';
    clone.style.pageBreakBefore = 'auto';
  } else {
    // html2pdf inserts a spacer before elements that ask for a page break,
    // which makes the repeated-header chunk start at the top of a page.
    clone.style.breakBefore = 'page';
    clone.style.pageBreakBefore = 'always';
  }

  return clone;
};

const splitTableAcrossPages = (table: HTMLTableElement, pageHeightPx: number): void => {
  const thead = table.tHead;
  const tbody = table.tBodies[0];
  if (!tbody || tbody.rows.length === 0) return;

  const bodyRows = Array.from(tbody.rows);
  const tableRect = table.getBoundingClientRect();
  const firstBodyRowTop = bodyRows[0].getBoundingClientRect().top;
  const headerHeight = Math.max(0, firstBodyRowTop - tableRect.top);

  const rowHeights = bodyRows.map((row, index) => {
    const top = row.getBoundingClientRect().top;
    const bottom =
      index + 1 < bodyRows.length
        ? bodyRows[index + 1].getBoundingClientRect().top
        : tableRect.bottom;
    return Math.max(0, bottom - top);
  });

  const marginTop = getMarginTop(table);
  const pageIndex = Math.floor(tableRect.top / pageHeightPx);
  const pageBottom = (pageIndex + 1) * pageHeightPx;
  const remaining = Math.max(0, pageBottom - tableRect.top);
  const pageBudget = Math.max(0, pageHeightPx - marginTop - 1);
  const headerAndFirstRow = headerHeight + (rowHeights[0] ?? 0);

  // If only the header (or less) fits at the bottom of the current page,
  // push the whole table to the next page instead of orphaning the header.
  const needsBreakBefore = remaining < headerAndFirstRow && remaining < pageHeightPx - 1;
  const firstPageBudget = needsBreakBefore ? pageBudget : Math.max(0, remaining - 1);

  const chunks = computeTableRowChunks({
    headerHeight,
    rowHeights,
    firstPageBudget,
    pageBudget,
  });

  if (chunks.length === 0) return;

  if (needsBreakBefore) {
    table.style.breakBefore = 'page';
    table.style.pageBreakBefore = 'always';
  }

  if (chunks.length <= 1) return;

  const firstChunkCount = chunks[0];
  const overflowRows = bodyRows.slice(firstChunkCount);
  for (const row of overflowRows) row.remove();

  let anchor: Element = table;
  let offset = firstChunkCount;

  for (let index = 1; index < chunks.length; index += 1) {
    const count = chunks[index];
    const chunkRows = bodyRows.slice(offset, offset + count);
    offset += count;

    const continuation = createContinuationTable(table, thead, chunkRows, anchor, pageHeightPx);
    anchor.parentNode?.insertBefore(continuation, anchor.nextSibling);
    anchor = continuation;
  }
};

/**
 * Image PDFs are captured as one tall canvas and sliced into pages, so a
 * `<thead>` cannot repeat by itself. Long tables are therefore split into
 * page-sized chunks with a cloned header and an explicit break before each
 * continuation chunk.
 */
export const paginateTablesForImageExport = (
  root: ParentNode,
  pageHeightPx: number
): void => {
  if (!Number.isFinite(pageHeightPx) || pageHeightPx <= 0) return;

  const tables = Array.from(root.querySelectorAll('table')) as HTMLTableElement[];

  for (const table of tables) {
    if (!table.isConnected) continue;
    splitTableAcrossPages(table, pageHeightPx);
  }
};
