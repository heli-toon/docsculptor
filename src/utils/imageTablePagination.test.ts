import { afterEach, describe, expect, it, vi } from 'vitest';
import { paginateTablesForImageExport } from './imageTablePagination';

const createRect = (top: number, height: number): DOMRect =>
  ({
    top,
    bottom: top + height,
    height,
    width: 100,
    left: 0,
    right: 100,
    x: 0,
    y: top,
    toJSON: () => ({}),
  }) as DOMRect;

const installRectStub = () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement
  ) {
    return createRect(Number(this.dataset.top ?? 0), Number(this.dataset.height ?? 0));
  });
};

const buildTableHtml = (
  rows: number,
  options: { top: number; tableHeight: number; rowHeight: number }
): string => {
  const { top, tableHeight, rowHeight } = options;
  const firstRowTop = top + 30;
  const bodyRows = Array.from({ length: rows }, (_, index) => {
    const rowTop = firstRowTop + index * rowHeight;
    return `<tr data-top="${rowTop}" data-height="${rowHeight}"><td>Row ${index + 1}</td></tr>`;
  }).join('');

  return (
    `<table data-top="${top}" data-height="${tableHeight}">` +
    `<thead><tr data-top="${top}" data-height="30"><th>Feature</th></tr></thead>` +
    `<tbody>${bodyRows}</tbody></table>`
  );
};

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('paginateTablesForImageExport', () => {
  it('splits a long table into page-sized chunks and repeats the header', () => {
    installRectStub();
    const root = document.createElement('div');
    document.body.appendChild(root);
    root.innerHTML = buildTableHtml(8, { top: 100, tableHeight: 830, rowHeight: 100 });

    paginateTablesForImageExport(root, 500);

    const tables = Array.from(root.querySelectorAll('table'));
    expect(tables).toHaveLength(3);

    const rowCounts = tables.map((table) => table.querySelectorAll('tbody tr').length);
    expect(rowCounts).toEqual([3, 4, 1]);

    tables.forEach((table) => {
      expect(table.querySelector('thead th')?.textContent).toBe('Feature');
    });

    expect((tables[1] as HTMLElement).style.breakBefore).toBe('page');
    expect((tables[2] as HTMLElement).style.breakBefore).toBe('page');

    const rowTexts = Array.from(root.querySelectorAll('tbody tr td')).map(
      (cell) => cell.textContent
    );
    expect(rowTexts).toEqual(Array.from({ length: 8 }, (_, index) => `Row ${index + 1}`));
  });

  it('pushes a table to the next page when only the header would fit', () => {
    installRectStub();
    const root = document.createElement('div');
    document.body.appendChild(root);
    root.innerHTML = buildTableHtml(2, { top: 380, tableHeight: 230, rowHeight: 100 });

    paginateTablesForImageExport(root, 500);

    const table = root.querySelector('table') as HTMLElement;
    expect(root.querySelectorAll('table')).toHaveLength(1);
    expect(table.style.breakBefore).toBe('page');
    expect(table.style.pageBreakBefore).toBe('always');
  });

  it('leaves a table that fits on the page untouched', () => {
    installRectStub();
    const root = document.createElement('div');
    document.body.appendChild(root);
    root.innerHTML = buildTableHtml(2, { top: 100, tableHeight: 230, rowHeight: 100 });

    paginateTablesForImageExport(root, 500);

    expect(root.querySelectorAll('table')).toHaveLength(1);
    const table = root.querySelector('table') as HTMLElement;
    expect(table.style.breakBefore).toBe('');
  });
});
