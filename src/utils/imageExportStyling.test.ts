import { describe, expect, it } from 'vitest';
import { DEFAULT_PDF_SETTINGS } from './settingsStorage';
import {
  EXPORT_CHECKBOX_CLASS,
  EXPORT_LIST_MARKER_CLASS,
  applyImageExportListStyles,
  applyImageExportTableStyles,
  applyImageExportTypography,
  getListDepth,
  getOrderedItemNumber,
} from './imageExportStyling';

const createRoot = (html: string): HTMLDivElement => {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
};

const markerFor = (item: Element): HTMLElement | null =>
  item.querySelector<HTMLElement>(`:scope > .${EXPORT_LIST_MARKER_CLASS}`);

describe('image export list markers', () => {
  it('renders explicit unordered bullets per nesting depth', () => {
    const root = createRoot(
      '<ul><li>Parent<ul><li>Child<ul><li>Grandchild</li></ul></li></ul></li></ul>'
    );

    applyImageExportListStyles(root);

    const outer = root.querySelector('ul > li')!;
    const child = outer.querySelector('ul > li')!;
    const grandchild = child.querySelector('ul > li')!;

    expect(markerFor(outer)?.textContent).toBe('•');
    expect(markerFor(child)?.textContent).toBe('◦');
    expect(markerFor(grandchild)?.textContent).toBe('▪');
    expect(outer.getAttribute('style')).toContain('list-style: none');
    expect((root.querySelector('ul') as HTMLElement).style.paddingLeft).toBe('1.75em');
    expect((child.parentElement as HTMLElement).style.paddingLeft).toBe('1.5em');
  });

  it('numbers ordered lists, including start and per-item value attributes', () => {
    const root = createRoot(
      '<ol start="3"><li>Three</li><li value="7">Seven</li><li>Eight</li></ol>'
    );

    applyImageExportListStyles(root);

    const items = Array.from(root.querySelectorAll('li'));
    expect(items.map((item) => markerFor(item)?.textContent)).toEqual(['3.', '7.', '8.']);
  });

  it('computes list depth and ordered numbers independently of rendering', () => {
    const root = createRoot('<ol start="2"><li>A</li><li>B</li></ol>');
    const list = root.querySelector('ol')!;
    const items = Array.from(list.querySelectorAll('li'));

    expect(getListDepth(list)).toBe(1);
    expect(getOrderedItemNumber(list, items[0])).toBe(2);
    expect(getOrderedItemNumber(list, items[1])).toBe(3);
  });

  it('replaces task-list checkboxes with a visible marker', () => {
    const root = createRoot(
      '<ul class="contains-task-list">' +
        '<li class="task-list-item"><input type="checkbox" checked disabled> Done</li>' +
        '<li class="task-list-item"><input type="checkbox" disabled> Todo</li>' +
        '</ul>'
    );

    applyImageExportListStyles(root);

    const [done, todo] = Array.from(root.querySelectorAll('li'));
    expect(done.querySelector('input')).toBeNull();
    expect(done.querySelector(`.${EXPORT_CHECKBOX_CLASS}`)?.textContent).toBe('✓');
    expect(todo.querySelector(`.${EXPORT_CHECKBOX_CLASS}`)?.textContent).toBe('');
    expect(markerFor(done)).toBeNull();
  });
});

describe('image export table styling', () => {
  it('preserves GFM alignment while allowing row-safe breaks and repeating headers', () => {
    const root = createRoot(
      '<table><thead><tr>' +
        '<th align="left">Left</th><th align="center">Center</th><th align="right">Right</th>' +
        '</tr></thead><tbody><tr>' +
        '<td align="left">A</td><td align="center">B</td><td align="right">C</td>' +
        '</tr></tbody></table>'
    );

    applyImageExportTableStyles(root);

    const table = root.querySelector('table') as HTMLElement;
    expect(table.style.pageBreakInside).toBe('auto');
    expect(table.style.breakInside).toBe('auto');

    const head = root.querySelector('thead') as HTMLElement;
    expect(head.style.display).toBe('table-header-group');

    const rows = Array.from(root.querySelectorAll('tr')) as HTMLElement[];
    rows.forEach((row) => {
      expect(row.style.pageBreakInside).toBe('avoid');
      expect(row.style.breakInside).toBe('avoid');
    });

    expect(Array.from(root.querySelectorAll('th')).map((cell) => (cell as HTMLElement).style.textAlign))
      .toEqual(['left', 'center', 'right']);
    expect(Array.from(root.querySelectorAll('td')).map((cell) => (cell as HTMLElement).style.textAlign))
      .toEqual(['left', 'center', 'right']);
  });
});

describe('image export typography', () => {
  it('applies distinct per-level heading sizes and the H1 rule', () => {
    const root = createRoot(
      '<h1>One</h1><h2>Two</h2><h3>Three</h3><h4>Four</h4><h5>Five</h5><h6>Six</h6>'
    );

    applyImageExportTypography(root, DEFAULT_PDF_SETTINGS);

    const sizes = Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6')).map(
      (heading) => (heading as HTMLElement).style.fontSize
    );
    expect(sizes).toEqual(['24px', '21.12px', '18.72px', '16.8px', '15.12px', '14px']);
    expect(new Set(sizes).size).toBe(6);

    const h1 = root.querySelector('h1') as HTMLElement;
    expect(h1.style.borderBottom).toContain('1px');
    expect(h1.style.paddingBottom).toBe('0.2em');
    expect((root.querySelector('h5') as HTMLElement).style.fontWeight).toBe('600');
  });

  it('styles blockquotes, links, inline code, and fenced code panels', () => {
    const root = createRoot(
      '<blockquote><p>Quote</p></blockquote>' +
        '<p><a href="https://example.com">Link</a> <code>inline()</code></p>' +
        '<pre><code class="hljs">const x = 1;</code></pre>'
    );

    applyImageExportTypography(root, DEFAULT_PDF_SETTINGS);

    const quote = root.querySelector('blockquote') as HTMLElement;
    expect(quote.style.borderLeft).toContain('4px');
    expect(quote.style.backgroundColor).not.toBe('');
    expect(quote.style.fontStyle).toBe('normal');

    const anchor = root.querySelector('a') as HTMLElement;
    expect(anchor.style.textDecoration).toContain('underline');
    expect(anchor.style.fontWeight).toBe('500');

    const inlineCode = root.querySelector('p code') as HTMLElement;
    expect(inlineCode.style.padding).toBe('0.15em 0.35em');
    expect(inlineCode.style.backgroundColor).not.toBe('');
    expect(inlineCode.style.overflowWrap).toBe('anywhere');
    expect(inlineCode.style.wordBreak).toBe('break-word');

    const pre = root.querySelector('pre') as HTMLElement;
    const blockCode = pre.querySelector('code') as HTMLElement;
    expect(pre.style.padding).toBe('1em 1.15em');
    expect(pre.style.borderRadius).toBe('0.75rem');
    expect(pre.style.backgroundColor).not.toBe('');
    expect(blockCode.style.padding).toBe('0px');
    expect(blockCode.style.backgroundColor).toBe('transparent');
  });

  it('wraps long code inside the printable width and hides scrollbars', () => {
    const root = createRoot(
      '<pre><code class="hljs language-python">' +
        'def greet(name: str) -&gt; str:    return f"Hello, {name}!"' +
        '</code></pre>'
    );

    applyImageExportTypography(root, DEFAULT_PDF_SETTINGS);

    const pre = root.querySelector('pre') as HTMLElement;
    expect(pre.style.whiteSpace).toBe('pre-wrap');
    expect(pre.style.overflowWrap).toBe('anywhere');
    expect(pre.style.wordBreak).toBe('break-word');
    expect(pre.style.width).toBe('100%');
    expect(pre.style.maxWidth).toBe('100%');
    expect(pre.style.boxSizing).toBe('border-box');
    expect(pre.style.overflow).toBe('hidden');
    expect(pre.style.overflowX).toBe('hidden');
    expect(pre.style.overflowY).toBe('hidden');

    const code = pre.querySelector('code') as HTMLElement;
    expect(code.style.display).toBe('block');
    expect(code.style.whiteSpace).toBe('pre-wrap');
    expect(code.style.overflowWrap).toBe('anywhere');
    expect(code.style.wordBreak).toBe('break-word');
    expect(code.style.maxWidth).toBe('100%');
    expect(code.style.boxSizing).toBe('border-box');
  });

  it('paints centered strikethroughs via linear-gradient instead of native line-through for html2canvas', () => {
    const root = createRoot(
      '<p><del>Deleted</del> and <s>struck</s> and <strike>legacy</strike></p>'
    );

    applyImageExportTypography(root, DEFAULT_PDF_SETTINGS);

    for (const selector of ['del', 's', 'strike']) {
      const el = root.querySelector(selector) as HTMLElement;
      expect(el.style.textDecoration).toBe('none');
      expect(el.style.backgroundImage).toContain('linear-gradient');
      expect(el.style.backgroundPosition).toBe('0px 56%');
      expect(el.style.backgroundSize).toBe('100% 1.25px');
      expect(el.style.backgroundRepeat).toBe('no-repeat');
    }
  });
});
