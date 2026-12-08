import { describe, expect, it } from 'vitest';
import { applyMarkdownFormat, computeDocumentStats } from './markdownEditor';

describe('markdownEditor helpers', () => {
  describe('applyMarkdownFormat', () => {
    it('wraps selected text with bold and italic markers', () => {
      const boldResult = applyMarkdownFormat('Hello world', 6, 11, 'bold');
      expect(boldResult.nextValue).toBe('Hello **world**');
      expect(boldResult.nextValue.slice(boldResult.selectionStart, boldResult.selectionEnd)).toBe('world');

      const italicResult = applyMarkdownFormat('Hello world', 0, 5, 'italic');
      expect(italicResult.nextValue).toBe('*Hello* world');
      expect(italicResult.nextValue.slice(italicResult.selectionStart, italicResult.selectionEnd)).toBe('Hello');
    });

    it('inserts placeholders when selection is empty', () => {
      const boldEmpty = applyMarkdownFormat('', 0, 0, 'bold');
      expect(boldEmpty.nextValue).toBe('**bold text**');
      expect(boldEmpty.nextValue.slice(boldEmpty.selectionStart, boldEmpty.selectionEnd)).toBe('bold text');
    });

    it('toggles and prefixes headings cleanly on the current line', () => {
      const plain = applyMarkdownFormat('Intro\nSection Title', 8, 8, 'heading');
      expect(plain.nextValue).toBe('Intro\n## Section Title');

      const h2ToH3 = applyMarkdownFormat('## Section Title', 5, 5, 'heading');
      expect(h2ToH3.nextValue).toBe('### Section Title');

      const h3ToPlain = applyMarkdownFormat('### Section Title', 5, 5, 'heading');
      expect(h3ToPlain.nextValue).toBe('Section Title');

      const emptyLine = applyMarkdownFormat('', 0, 0, 'heading');
      expect(emptyLine.nextValue).toBe('## Heading');
    });

    it('formats code blocks, links, tables, and horizontal rules', () => {
      const code = applyMarkdownFormat('const x = 1;', 0, 12, 'codeBlock');
      expect(code.nextValue).toBe('```\nconst x = 1;\n```');

      const linkWithText = applyMarkdownFormat('Read Docs', 5, 9, 'link');
      expect(linkWithText.nextValue).toBe('Read [Docs](https://example.com)');

      const linkWithUrl = applyMarkdownFormat('https://docsculptor.app', 0, 23, 'link');
      expect(linkWithUrl.nextValue).toBe('[link text](https://docsculptor.app)');

      const table = applyMarkdownFormat('Intro', 5, 5, 'table');
      expect(table.nextValue).toContain('| Column 1 | Column 2 |');
      expect(table.nextValue).toContain('| --- | --- |');

      const hr = applyMarkdownFormat('Above', 5, 5, 'hr');
      expect(hr.nextValue).toBe('Above\n\n---');

      const pageBreak = applyMarkdownFormat('Section 1', 9, 9, 'pageBreak');
      expect(pageBreak.nextValue).toBe('Section 1\n\n<!-- pagebreak -->');
    });
  });

  describe('computeDocumentStats', () => {
    it('computes words, characters, and reading time accurately', () => {
      expect(computeDocumentStats('')).toEqual({
        words: 0,
        characters: 0,
        readingMinutes: 0,
        readingTimeLabel: '0 min read',
      });

      expect(computeDocumentStats('Hello   world\n\nmarkdown')).toEqual({
        words: 3,
        characters: 23,
        readingMinutes: 1,
        readingTimeLabel: '< 1 min read',
      });

      const twoFiftyWords = Array.from({ length: 250 }, () => 'word').join(' ');
      expect(computeDocumentStats(twoFiftyWords).readingMinutes).toBe(2);
      expect(computeDocumentStats(twoFiftyWords).readingTimeLabel).toBe('2 min read');
    });
  });
});
