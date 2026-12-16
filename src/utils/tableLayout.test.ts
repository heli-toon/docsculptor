import { describe, expect, it } from 'vitest';
import {
  computeTableColumnWidths,
  computeTableRowChunks,
  getTableCellAlignment,
} from './tableLayout';

describe('getTableCellAlignment', () => {
  it('reads GFM align attributes and inline text-align styles', () => {
    const left = document.createElement('td');
    left.setAttribute('align', 'left');

    const center = document.createElement('td');
    center.setAttribute('align', 'center');

    const right = document.createElement('th');
    right.setAttribute('align', 'right');

    const styled = document.createElement('td');
    styled.style.textAlign = 'center';

    const fallback = document.createElement('td');

    expect(getTableCellAlignment(left)).toBe('left');
    expect(getTableCellAlignment(center)).toBe('center');
    expect(getTableCellAlignment(right)).toBe('right');
    expect(getTableCellAlignment(styled)).toBe('center');
    expect(getTableCellAlignment(fallback)).toBe('left');
  });
});

describe('computeTableRowChunks', () => {
  it('splits rows into page-sized chunks with the header repeated on each page', () => {
    const chunks = computeTableRowChunks({
      headerHeight: 30,
      rowHeights: [100, 100, 100, 100, 100, 100, 100],
      firstPageBudget: 250, // header + 2 rows on the first page
      pageBudget: 230, // header + 2 rows per continuation page
    });

    expect(chunks).toEqual([2, 2, 2, 1]);
    expect(chunks.reduce((total, count) => total + count, 0)).toBe(7);
  });

  it('keeps at least one row per chunk even when the page budget is tiny', () => {
    const chunks = computeTableRowChunks({
      headerHeight: 80,
      rowHeights: [200, 200],
      firstPageBudget: 50,
      pageBudget: 50,
    });

    expect(chunks).toEqual([1, 1]);
  });
});

describe('computeTableColumnWidths', () => {
  it('sizes columns from content instead of dividing the width equally', () => {
    const widths = computeTableColumnWidths({
      tableWidth: 170,
      desiredWidths: [60, 20, 15],
      minWidths: [30, 10, 8],
      minColumnWidth: 12,
      maxColumnWidth: 93.5,
    });

    expect(widths[0]).toBeGreaterThan(widths[1]);
    expect(widths[1]).toBeGreaterThan(widths[2]);
    expect(widths.reduce((total, width) => total + width, 0)).toBeCloseTo(170, 5);
  });

  it('keeps the longest word intact when the table must shrink', () => {
    const minWidths = [40, 30, 25];
    const widths = computeTableColumnWidths({
      tableWidth: 110,
      desiredWidths: [60, 40, 30],
      minWidths,
      minColumnWidth: 10,
      maxColumnWidth: 80,
    });

    widths.forEach((width, index) => {
      expect(width).toBeGreaterThanOrEqual(minWidths[index] - 1e-6);
    });
    expect(widths.reduce((total, width) => total + width, 0)).toBeCloseTo(110, 5);
  });
});
