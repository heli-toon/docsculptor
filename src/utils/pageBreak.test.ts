import { describe, expect, it } from 'vitest';
import { renderDocumentToHtml } from '../hooks/useMarkdown';
import { PAGE_BREAK_CLASS, replaceHtmlPageBreaks } from './pageBreak';
import { sanitizeHtml } from './sanitizeHtml';

describe('Explicit manual page break support', () => {
  it('transforms <!-- pagebreak --> and \\newpage in Markdown into safe page-break markers', async () => {
    const md = '# Section 1\n\nFirst part.\n\n<!-- pagebreak -->\n\n# Section 2\n\n\\newpage\n\n# Section 3';
    const html = await renderDocumentToHtml(md, 'markdown');

    const container = document.createElement('div');
    container.innerHTML = html;

    const breaks = container.querySelectorAll(`.${PAGE_BREAK_CLASS}`);
    expect(breaks).toHaveLength(2);
    expect(breaks[0].getAttribute('role')).toBe('separator');
    expect(breaks[0].getAttribute('aria-label')).toBe('Page break');
    expect(container.querySelector('#section-1')?.textContent).toBe('Section 1');
    expect(container.querySelector('#section-2')?.textContent).toBe('Section 2');
    expect(container.querySelector('#section-3')?.textContent).toBe('Section 3');
  });

  it('splits single-newline paragraphs around page breaks without leaving stray wrapper paragraphs', async () => {
    const md = 'Line one\n<!-- pagebreak -->\nLine two\n\\newpage\nLine three';
    const html = await renderDocumentToHtml(md, 'markdown');

    const container = document.createElement('div');
    container.innerHTML = html;

    expect(container.querySelectorAll(`.${PAGE_BREAK_CLASS}`)).toHaveLength(2);
    expect(container.textContent).toContain('Line one');
    expect(container.textContent).toContain('Line two');
    expect(container.textContent).toContain('Line three');
  });

  it('does not transform pagebreak markers inside fenced or inline code', async () => {
    const md = 'Use `<!-- pagebreak -->` or `\\newpage`.\n\n```markdown\n<!-- pagebreak -->\n\\newpage\n```';
    const html = await renderDocumentToHtml(md, 'markdown');

    const container = document.createElement('div');
    container.innerHTML = html;

    expect(container.querySelectorAll(`.${PAGE_BREAK_CLASS}`)).toHaveLength(0);
    expect(container.querySelector('pre code')?.textContent).toContain('<!-- pagebreak -->');
    expect(container.querySelector('pre code')?.textContent).toContain('\\newpage');
  });

  it('transforms <!-- pagebreak --> in raw HTML outside code blocks and survives sanitization', () => {
    const rawHtml = '<p>Part A</p><!-- pagebreak --><pre>&lt;!-- pagebreak --&gt;</pre><p>Part B</p>';
    const transformed = replaceHtmlPageBreaks(rawHtml);
    const sanitized = sanitizeHtml(transformed);

    const container = document.createElement('div');
    container.innerHTML = sanitized;

    expect(container.querySelectorAll(`.${PAGE_BREAK_CLASS}`)).toHaveLength(1);
    expect(container.querySelector('pre')?.textContent).toContain('<!-- pagebreak -->');
  });
});
