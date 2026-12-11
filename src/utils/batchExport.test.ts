import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PDF_SETTINGS } from './settingsStorage';
import type { BatchItemUpdate, MarkdownFile } from '../types';

vi.mock('../hooks/useMarkdown', () => ({
  renderDocumentToHtml: vi.fn(async (content: string) => `<p>${content}</p>`),
}));

import {
  ensureUniquePdfFileName,
  getBatchPdfFileName,
  runBatchPdfExport,
} from './batchExport';

const makeFile = (name: string, content = '# Title'): MarkdownFile => ({
  name,
  content,
  type: 'markdown',
  size: content.length,
  lastModified: Date.now(),
});

describe('ensureUniquePdfFileName', () => {
  it('appends numeric suffixes while preserving the extension', () => {
    const used = new Set<string>();
    const first = ensureUniquePdfFileName('Report.pdf', used);
    used.add(first.toLowerCase());
    const second = ensureUniquePdfFileName('Report.pdf', used);
    used.add(second.toLowerCase());
    const third = ensureUniquePdfFileName('report.PDF', used);

    expect(first).toBe('Report.pdf');
    expect(second).toBe('Report (2).pdf');
    expect(third).toBe('report (3).PDF');
  });
});

describe('getBatchPdfFileName', () => {
  it('strips source extensions and sanitizes unsafe characters', () => {
    expect(getBatchPdfFileName(makeFile('My Spec.md'))).toBe('My Spec.pdf');
    expect(getBatchPdfFileName(makeFile('API: v2 / Auth?.markdown'))).toBe('API v2 Auth.pdf');
  });
});

describe('runBatchPdfExport', () => {
  it('isolates failures and zips only successful PDFs', async () => {
    const files = [makeFile('one.md'), makeFile('two.md'), makeFile('one.md')];
    const updates: Array<{ index: number; update: BatchItemUpdate }> = [];
    const progress: number[] = [];

    const exportPdfBlob = vi.fn(async (_html: string, fileName: string) => {
      if (fileName === 'two') {
        throw new Error('render exploded');
      }
      return new Blob([`pdf:${fileName}`], { type: 'application/pdf' });
    });

    const result = await runBatchPdfExport(
      files,
      DEFAULT_PDF_SETTINGS,
      exportPdfBlob,
      {
        onItemUpdate: (index, update) => updates.push({ index, update }),
        onProgress: (completed) => progress.push(completed),
      }
    );

    expect(exportPdfBlob).toHaveBeenCalledTimes(3);
    expect(result.succeeded.map((item) => item.fileName)).toEqual([
      'one.pdf',
      'one (2).pdf',
    ]);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0].fileName).toBe('two.md');
    expect(result.zipBlob).toBeInstanceOf(Blob);
    expect(result.zipBlob?.size).toBeGreaterThan(0);

    expect(updates.some(({ update }) => update.status === 'error')).toBe(true);
    expect(updates.filter(({ update }) => update.status === 'done')).toHaveLength(2);
    expect(progress).toEqual([1, 2, 3]);
  });

  it('returns no archive when every export fails', async () => {
    const result = await runBatchPdfExport(
      [makeFile('broken.md')],
      DEFAULT_PDF_SETTINGS,
      async () => {
        throw new Error('cannot export');
      }
    );

    expect(result.succeeded).toHaveLength(0);
    expect(result.failed).toHaveLength(1);
    expect(result.zipBlob).toBeNull();
  });
});
