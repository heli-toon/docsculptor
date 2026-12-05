import { describe, expect, it } from 'vitest';
import {
  extractDocumentTitle,
  inferFileBaseName,
  inferFileName,
  sanitizeFileBaseName,
  stripInlineMarkdown,
} from './inferFileName';

describe('inferFileName utilities', () => {
  describe('Markdown title inference', () => {
    it('extracts ATX H1 headings and appends .md extension', () => {
      const md = '# Quarterly Architecture Review\n\nSome body content.';
      expect(inferFileName(md, 'markdown')).toBe('Quarterly Architecture Review.md');
    });

    it('strips optional trailing hashes from ATX headings', () => {
      const md = '# Release Notes ###\n\nDetails here.';
      expect(inferFileBaseName(md, 'markdown')).toBe('Release Notes');
    });

    it('ignores leading blank lines and YAML frontmatter', () => {
      const md = [
        '',
        '---',
        'title: Frontmatter Title',
        'author: Ada',
        '---',
        '',
        '# Actual Document Heading',
        '',
        'Paragraph.',
      ].join('\n');
      expect(inferFileName(md, 'markdown')).toBe('Actual Document Heading.md');
    });

    it('ignores headings inside fenced code blocks', () => {
      const md = [
        '```markdown',
        '# Comment Inside Code Block',
        '```',
        '',
        '# Real Heading',
      ].join('\n');
      expect(inferFileBaseName(md, 'markdown')).toBe('Real Heading');
    });

    it('extracts Setext H1 headings', () => {
      const md = 'Project Onboarding Guide\n========================\n\nWelcome!';
      expect(inferFileName(md, 'markdown')).toBe('Project Onboarding Guide.md');
    });

    it('extracts embedded HTML <h1> inside Markdown', () => {
      const md = '<h1 align="center">DocSculptor Overview</h1>\n\nDetails.';
      expect(inferFileName(md, 'markdown')).toBe('DocSculptor Overview.md');
    });
  });

  describe('HTML title inference', () => {
    it('extracts the first non-empty <h1> and appends .html extension', () => {
      const html = '<html><head><title>Ignored Title</title></head><body><h1>   </h1><h1>System Design Doc</h1></body></html>';
      expect(inferFileName(html, 'html')).toBe('System Design Doc.html');
    });

    it('falls back to <title> when no <h1> is present', () => {
      const html = '<!doctype html><html><head><title>API Specification</title></head><body><p>Hello</p></body></html>';
      expect(inferFileName(html, 'html')).toBe('API Specification.html');
    });
  });

  describe('Formatting removal and sanitization', () => {
    it('strips inline Markdown formatting, links, images, and inline code', () => {
      const raw = '**Bold** *Italic* `inlineCode` [Docs](https://example.com) ![Logo](logo.png) ~~old~~';
      expect(stripInlineMarkdown(raw)).toBe('Bold Italic inlineCode Docs Logo old');

      const md = '# **API** `v2` [Guide](https://example.com/guide)\n\nText';
      expect(inferFileBaseName(md, 'markdown')).toBe('API v2 Guide');
    });

    it('removes filesystem-unsafe characters and collapses whitespace', () => {
      const raw = 'API v2: Auth / Tokens? <Draft> | "2026" *Final*\\Path';
      expect(sanitizeFileBaseName(raw)).toBe('API v2 Auth Tokens Draft 2026 Final Path');

      const md = '# API v2: Auth / Tokens? | "2026" Final\\Path';
      expect(inferFileBaseName(md, 'markdown')).toBe('API v2 Auth Tokens 2026 Final Path');
    });

    it('truncates long titles cleanly at word boundaries', () => {
      const longTitle =
        'Comprehensive Enterprise Platform Architecture Migration Strategy and Operational Runbook for Distributed Services';
      const sanitized = sanitizeFileBaseName(longTitle);
      expect(sanitized.length).toBeLessThanOrEqual(80);
      expect(sanitized.endsWith(' ')).toBe(false);
    });

    it('handles Windows reserved device names safely', () => {
      expect(sanitizeFileBaseName('CON')).toBe('CON-doc');
      expect(sanitizeFileBaseName('lpt1')).toBe('lpt1-doc');
    });
  });

  describe('Empty and no-heading fallbacks', () => {
    it('falls back to pasted-content when content is empty or has no H1 heading', () => {
      expect(inferFileName('', 'markdown')).toBe('pasted-content.md');
      expect(inferFileName('   \n\n  ', 'html')).toBe('pasted-content.html');
      expect(inferFileName('## Only H2 Heading\n\nBody text.', 'markdown')).toBe('pasted-content.md');
      expect(inferFileName('<p>Just a paragraph</p>', 'html')).toBe('pasted-content.html');
    });

    it('falls back when heading consists solely of unsafe characters', () => {
      expect(extractDocumentTitle('# /\\:*?"<>|', 'markdown')).toBe('/\\:*?"<>|');
      expect(inferFileName('# /\\:*?"<>|', 'markdown')).toBe('pasted-content.md');
    });
  });
});
