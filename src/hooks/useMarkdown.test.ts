import { describe, expect, it } from 'vitest';
import { renderDocumentToHtml } from './useMarkdown';
import { sanitizeHtml } from '../utils/sanitizeHtml';

const toContainer = (html: string): HTMLDivElement => {
  const container = document.createElement('div');
  container.innerHTML = html;
  return container;
};

describe('GitHub-style callouts', () => {
  it('renders each supported alert type as a styled callout with a real title', async () => {
    const md = [
      '> [!NOTE]\n> Informational body.',
      '> [!TIP]\n> Helpful body.',
      '> [!IMPORTANT]\n> Important body.',
      '> [!WARNING]\n> Warning body.',
      '> [!CAUTION]\n> Caution body.',
    ].join('\n\n');

    const html = await renderDocumentToHtml(md, 'markdown');
    const container = toContainer(html);

    for (const type of ['note', 'tip', 'important', 'warning', 'caution']) {
      const callout = container.querySelector(`blockquote.docsculptor-callout-${type}`);
      expect(callout).not.toBeNull();
      expect(callout?.getAttribute('role')).toBe('note');
      expect(callout?.querySelector('.docsculptor-callout-title')).not.toBeNull();
    }
  });

  it('uses a custom title when one is provided after the alert marker', async () => {
    const html = await renderDocumentToHtml(
      '> [!WARNING] Migration Advisory\n> Back up your database first.',
      'markdown'
    );
    const callout = toContainer(html).querySelector('blockquote.docsculptor-callout-warning');

    expect(callout?.querySelector('.docsculptor-callout-title')?.textContent).toBe(
      'Migration Advisory'
    );
    expect(callout?.textContent).toContain('Back up your database first.');
    expect(callout?.textContent).not.toContain('[!WARNING]');
  });

  it('leaves ordinary blockquotes untouched', async () => {
    const html = await renderDocumentToHtml('> Just a regular quote.', 'markdown');
    const container = toContainer(html);

    expect(container.querySelector('.docsculptor-callout')).toBeNull();
    expect(container.querySelector('blockquote')?.textContent).toContain('Just a regular quote.');
  });
});

describe('GFM task lists', () => {
  it('keeps task checkboxes and their checked state through sanitization', async () => {
    const html = await renderDocumentToHtml('- [x] Done\n- [ ] Todo', 'markdown');
    const container = toContainer(html);

    expect(container.querySelectorAll('li.task-list-item')).toHaveLength(2);

    const boxes = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(boxes).toHaveLength(2);
    expect(boxes[0].checked).toBe(true);
    expect(boxes[1].checked).toBe(false);
    expect(boxes[0].disabled).toBe(true);
  });

  it('preserves ordered-list start values used for export numbering', async () => {
    const html = await renderDocumentToHtml('3. Three\n4. Four', 'markdown');
    const list = toContainer(html).querySelector('ol');

    expect(list?.getAttribute('start')).toBe('3');
  });
});

describe('GFM table alignment', () => {
  it('preserves column alignment attributes through rendering and sanitization', async () => {
    const html = await renderDocumentToHtml(
      '| Left | Center | Right |\n| :--- | :---: | ---: |\n| A | B | C |',
      'markdown'
    );
    const container = toContainer(html);

    const headers = Array.from(container.querySelectorAll('thead th'));
    expect(headers.map((cell) => cell.getAttribute('align'))).toEqual([
      'left',
      'center',
      'right',
    ]);

    const cells = Array.from(container.querySelectorAll('tbody td'));
    expect(cells.map((cell) => cell.getAttribute('align'))).toEqual([
      'left',
      'center',
      'right',
    ]);
  });
});

describe('GFM tables and images', () => {
  it('keeps local image sources and titles in rendered markdown', async () => {
    const html = await renderDocumentToHtml(
      '![DocSculptor logo](/logo.png "DocSculptor Logo")',
      'markdown'
    );
    const image = toContainer(html).querySelector('img');

    expect(image?.getAttribute('src')).toBe('/logo.png');
    expect(image?.getAttribute('alt')).toBe('DocSculptor logo');
    expect(image?.getAttribute('title')).toBe('DocSculptor Logo');
  });
});

describe('Pandoc/ChatGPT-style math delimiters', () => {
  it('renders inline and display math through KaTeX with escaped underscores normalized', async () => {
    const html = await renderDocumentToHtml(
      [
        'Quadratic: \\\\(x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\\\\).',
        '',
        '\\\\[ \\sum\\_{i=1}^{n} i = \\frac{n(n+1)}{2} \\\\]',
        '',
        '\\\\[ \\int_a^b f(x)\\\\,dx = F(b)-F(a) \\\\]',
      ].join('\n'),
      'markdown'
    );
    const container = toContainer(html);

    expect(container.querySelector('.katex')).not.toBeNull();
    expect(container.querySelector('.katex-display')).not.toBeNull();
    expect(container.querySelectorAll('.katex-display')).toHaveLength(2);
    expect(html).not.toContain('\\\\(');
    expect(html).not.toContain('\\\\[');

    const annotations = Array.from(container.querySelectorAll('annotation')).map(
      (node) => node.textContent
    );
    expect(annotations).toContain('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
    expect(annotations).toContain('\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}');
    expect(annotations).toContain('\\int_a^b f(x)\\,dx = F(b)-F(a)');
  });

  it('renders matrices with intact MathML rows and columns', async () => {
    const html = await renderDocumentToHtml(
      '\\\\[ A = \\begin{bmatrix} 1 & 2 & 3 \\\\\\ 4 & 5 & 6 \\\\\\ 7 & 8 & 9 \\end{bmatrix} \\\\]',
      'markdown'
    );
    const container = toContainer(html);

    expect(container.querySelector('.katex-display')).not.toBeNull();
    expect(container.querySelectorAll('math mtable mtr')).toHaveLength(3);
    expect(container.querySelectorAll('math mtable mtd')).toHaveLength(9);
    expect(container.querySelector('annotation')?.textContent).toBe(
      'A = \\begin{bmatrix} 1 & 2 & 3 \\\\ 4 & 5 & 6 \\\\ 7 & 8 & 9 \\end{bmatrix}'
    );
  });

  it('does not convert math inside fenced code blocks, inline code, or existing dollar math', async () => {
    const html = await renderDocumentToHtml(
      [
        '`\\(not math\\)`',
        '',
        '```',
        '\\[not display math\\]',
        '```',
        '',
        '$a + b$',
      ].join('\n'),
      'markdown'
    );
    const container = toContainer(html);

    expect(container.querySelector('.katex')).not.toBeNull();
    expect(container.querySelector('code')?.textContent).toContain('\\(not math\\)');
    expect(container.querySelector('pre')?.textContent).toContain('\\[not display math\\]');
  });
});

describe('GFM footnotes', () => {
  it('keeps footnote sections, references, and back-links while stripping data attributes', async () => {
    const html = await renderDocumentToHtml(
      'A statement with a footnote.[^1]\n\n[^1]: The footnote detail.',
      'markdown'
    );
    const container = toContainer(html);

    const section = container.querySelector('section.footnotes');
    expect(section).not.toBeNull();
    expect(section?.hasAttribute('data-footnotes')).toBe(false);

    const reference = container.querySelector('p sup a');
    expect(reference?.getAttribute('href')).toBe('#user-content-fn-1');
    expect(reference?.getAttribute('id')).toBe('user-content-fnref-1');
    expect(reference?.hasAttribute('data-footnote-ref')).toBe(false);

    const item = container.querySelector('section.footnotes li#user-content-fn-1');
    expect(item?.textContent).toContain('The footnote detail.');

    const backlink = item?.querySelector('a');
    expect(backlink?.getAttribute('href')).toBe('#user-content-fnref-1');
    expect(backlink?.getAttribute('aria-label')).toBe('Back to reference 1');
  });

  it('does not loosen sanitization to allow scripts in footnotes', async () => {
    const html = await renderDocumentToHtml(
      'Text[^1]\n\n[^1]: <script>window.__xss = true</script> Safe footnote.',
      'markdown'
    );
    const sanitized = sanitizeHtml(html);
    const container = toContainer(sanitized);

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('section.footnotes')).not.toBeNull();
    expect(container.textContent).toContain('Safe footnote.');
  });
});
