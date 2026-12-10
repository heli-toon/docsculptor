import { describe, expect, it } from 'vitest';
import {
  formatPdfDate,
  resolveDocumentTitle,
  resolvePdfTokens,
  sanitizePdfText,
} from './pdfTokens';

describe('pdfTokens', () => {
  describe('resolvePdfTokens', () => {
    it('replaces title, page, totalPages, and date tokens', () => {
      const result = resolvePdfTokens(
        '{{title}} — Page {{page}} of {{totalPages}} ({{date}})',
        {
          title: 'Architecture Spec',
          page: 2,
          totalPages: 5,
          date: 'Dec 6, 2026',
        }
      );

      expect(result).toBe('Architecture Spec — Page 2 of 5 (Dec 6, 2026)');
    });

    it('supports optional whitespace inside braces and dollar signs in title', () => {
      const result = resolvePdfTokens('{{ title }} | {{ page }}/{{ totalPages }}', {
        title: 'Budget $100 & $& Plan',
        page: 1,
        totalPages: 3,
        date: 'Dec 6, 2026',
      });

      expect(result).toBe('Budget $100 & $& Plan | 1/3');
    });

    it('leaves unknown placeholders untouched and returns empty string for empty template', () => {
      expect(resolvePdfTokens('', { title: 'Doc', page: 1, totalPages: 1, date: 'Today' })).toBe('');
      expect(
        resolvePdfTokens('{{unknown}} {{page}}', {
          title: 'Doc',
          page: 1,
          totalPages: 1,
          date: 'Today',
        })
      ).toBe('{{unknown}} 1');
    });
  });

  describe('resolveDocumentTitle', () => {
    it('prefers explicit coverTitle override when provided', () => {
      expect(
        resolveDocumentTitle('<h1>HTML Heading</h1>', 'file-name', 'Custom Cover Title')
      ).toBe('Custom Cover Title');
    });

    it('extracts the first H1 from HTML when coverTitle is empty', () => {
      expect(
        resolveDocumentTitle('<h2>TOC</h2><h1>Quarterly <code>Review</code></h1>', 'draft-v1', '')
      ).toBe('Quarterly Review');
    });

    it('falls back to filename when no H1 exists and strips file extensions', () => {
      expect(resolveDocumentTitle('<p>No heading here</p>', 'notes.md')).toBe('notes');
      expect(resolveDocumentTitle('', '  ')).toBe('Untitled Document');
    });
  });

  describe('sanitizePdfText', () => {
    it('keeps WinAnsi punctuation while normalizing smart quotes, arrows, and emojis', () => {
      expect(sanitizePdfText('© 2026 “DocSculptor” — v1 → v2 🚀 • Draft…')).toBe(
        '© 2026 "DocSculptor" — v1 -> v2 • Draft...'
      );
    });

    it('preserves accented characters, em dashes, arrows, and symbols in Unicode mode', () => {
      expect(sanitizePdfText('Café — naïve → 5 µm 🚀', true)).toBe('Café — naïve → 5 µm');
    });
  });

  describe('formatPdfDate', () => {
    it('formats a Date deterministically', () => {
      const formatted = formatPdfDate(new Date('2026-12-06T12:00:00Z'));
      expect(formatted).toContain('2026');
    });
  });
});
