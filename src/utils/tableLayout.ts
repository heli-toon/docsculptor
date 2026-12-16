export type TableCellAlignment = 'left' | 'center' | 'right';

const ALIGNMENTS = new Set<TableCellAlignment>(['left', 'center', 'right']);

/**
 * Resolves the effective alignment for a table cell. GFM emits an `align`
 * attribute, while hand-written HTML may use an inline `text-align` style.
 */
export const getTableCellAlignment = (cell: Element): TableCellAlignment => {
  const attribute = (cell.getAttribute('align') ?? '').trim().toLowerCase();
  if (ALIGNMENTS.has(attribute as TableCellAlignment)) {
    return attribute as TableCellAlignment;
  }

  const inlineStyle = (cell as HTMLElement).style?.textAlign?.trim().toLowerCase();
  if (ALIGNMENTS.has(inlineStyle as TableCellAlignment)) {
    return inlineStyle as TableCellAlignment;
  }

  return 'left';
};

export interface TableChunkOptions {
  /** Height of the repeated header block, in pixels. */
  headerHeight: number;
  /** Measured height of each body row, in pixels. */
  rowHeights: number[];
  /** Space available on the page where the table starts, in pixels. */
  firstPageBudget: number;
  /** Space available on each continuation page, in pixels. */
  pageBudget: number;
}

/**
 * Splits table body rows into page-sized chunks. Every chunk repeats the
 * header, and each chunk always contains at least one row so a pathological
 * page height can never produce an empty chunk.
 */
export const computeTableRowChunks = ({
  headerHeight,
  rowHeights,
  firstPageBudget,
  pageBudget,
}: TableChunkOptions): number[] => {
  if (rowHeights.length === 0) return [];

  const chunks: number[] = [];
  let index = 0;
  let budget = Math.max(0, firstPageBudget);

  while (index < rowHeights.length) {
    let used = Math.max(0, headerHeight);
    let count = 0;

    while (index + count < rowHeights.length) {
      const height = Math.max(0, rowHeights[index + count]);
      if (count > 0 && used + height > budget) break;
      used += height;
      count += 1;
      if (used > budget) break;
    }

    if (count === 0) count = 1;
    chunks.push(count);
    index += count;
    budget = Math.max(0, pageBudget);
  }

  return chunks;
};

export interface ColumnWidthOptions {
  /** Total width available to the table body, in millimetres. */
  tableWidth: number;
  /** Preferred width per column based on its widest cell, in millimetres. */
  desiredWidths: number[];
  /** Minimum width per column that still keeps the longest word intact. */
  minWidths: number[];
  minColumnWidth: number;
  maxColumnWidth: number;
}

/**
 * Allocates column widths from measured content. Columns keep their longest
 * word intact when possible, grow to fill the table, and shrink
 * proportionally (never below the word-safe minimum) when the table is
 * narrower than its content.
 */
export const computeTableColumnWidths = ({
  tableWidth,
  desiredWidths,
  minWidths,
  minColumnWidth,
  maxColumnWidth,
}: ColumnWidthOptions): number[] => {
  const columnCount = desiredWidths.length;
  if (columnCount === 0) return [];

  const available = Math.max(1, tableWidth);
  const minCol = Math.max(0, Math.min(minColumnWidth, available / columnCount));
  const maxCol = Math.max(minCol, maxColumnWidth, available / columnCount);

  const clamp = (value: number, lower: number, upper: number): number =>
    Math.min(upper, Math.max(lower, value));

  const desired = desiredWidths.map((width) => clamp(width, minCol, maxCol));
  const minimums = minWidths.map((width) => clamp(width, minCol, maxCol));

  const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
  let widths = desired;
  const desiredSum = sum(desired);

  if (desiredSum > available) {
    const minSum = sum(minimums);

    if (minSum >= available) {
      // Even the word-safe minimums do not fit: scale them down uniformly.
      widths = minimums.map((width) => (minSum === 0 ? available / columnCount : (width * available) / minSum));
    } else {
      const excess = desiredSum - available;
      const reducible = desired.reduce(
        (total, width, index) => total + Math.max(0, width - minimums[index]),
        0
      );

      widths = desired.map((width, index) => {
        const reduciblePart = Math.max(0, width - minimums[index]);
        return width - (reducible > 0 ? (excess * reduciblePart) / reducible : 0);
      });
    }
  } else if (desiredSum < available) {
    // Grow columns toward the max constraint, distributing leftover space
    // proportionally to the content that is already there.
    let remaining = available - desiredSum;
    widths = [...desired];
    const capped = new Set<number>();

    for (let pass = 0; pass < columnCount && remaining > 1e-9; pass += 1) {
      const active = widths
        .map((_, index) => index)
        .filter((index) => !capped.has(index) && widths[index] < maxCol - 1e-9);
      if (active.length === 0) break;

      const activeWeight = active.reduce(
        (total, index) => total + Math.max(widths[index], 0.0001),
        0
      );
      let distributed = 0;

      for (const index of active) {
        const share = remaining * (Math.max(widths[index], 0.0001) / activeWeight);
        const room = maxCol - widths[index];
        const addition = Math.min(share, room);
        widths[index] += addition;
        distributed += addition;
        if (room <= addition + 1e-9) capped.add(index);
      }

      if (distributed <= 1e-9) break;
      remaining -= distributed;
    }
  }

  // Absorb floating-point drift so the columns line up with the table border.
  const currentSum = sum(widths);
  const drift = available - currentSum;
  if (widths.length > 0) {
    widths[widths.length - 1] = Math.max(0, widths[widths.length - 1] + drift);
  }

  return widths;
};
