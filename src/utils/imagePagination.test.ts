import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyImageExportPagination } from './imagePagination';

const createRect = (top: number, height: number): DOMRect =>
  ({
    top,
    bottom: top + height,
    height,
    width: 500,
    left: 0,
    right: 500,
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

const buildRoot = (html: string): HTMLDivElement => {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
};

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('applyImageExportPagination', () => {
  it('moves a heading to the next page when its content would start on a new page', () => {
    installRectStub();
    const root = buildRoot(
      '<h2 data-top="460" data-height="30">Stranded</h2>' +
        '<p data-top="500" data-height="40">First paragraph.</p>'
    );

    applyImageExportPagination(root, 500);

    const heading = root.querySelector('h2') as HTMLElement;
    expect(heading.style.breakBefore).toBe('page');
    expect(heading.style.pageBreakBefore).toBe('always');
  });

  it('keeps a heading in place when its heading and first content line fit', () => {
    installRectStub();
    const root = buildRoot(
      '<h2 data-top="300" data-height="30">Heading</h2>' +
        '<p data-top="335" data-height="40">Paragraph.</p>'
    );

    applyImageExportPagination(root, 500);

    const heading = root.querySelector('h2') as HTMLElement;
    expect(heading.style.breakBefore).toBe('');
  });

  it('moves a heading when leading text only fits a sliver at the page edge', () => {
    installRectStub();
    const root = buildRoot(
      '<h2 data-top="440" data-height="30">Heading</h2>' +
        '<p data-top="490" data-height="60">Paragraph text.</p>'
    );

    applyImageExportPagination(root, 500);

    expect((root.querySelector('h2') as HTMLElement).style.breakBefore).toBe('page');
  });

  it('moves the heading with a following code block that html2pdf avoids splitting', () => {
    installRectStub();
    const root = buildRoot(
      '<h3 data-top="420" data-height="28">Code heading</h3>' +
        '<pre data-height="160"><code>const x = 1;</code></pre>'
    );
    // The pre sits at 460..620 and straddles the page boundary at 500.
    (root.querySelector('pre') as HTMLElement).dataset.top = '460';

    applyImageExportPagination(root, 500);

    expect((root.querySelector('h3') as HTMLElement).style.breakBefore).toBe('page');
  });

  it('applies orphan/widow control to paragraphs that would leave a single line', () => {
    installRectStub();
    const root = buildRoot(
      '<p data-top="450" data-height="66">Three line paragraph that would split awkwardly.</p>'
    );

    applyImageExportPagination(root, 500);

    const paragraph = root.querySelector('p') as HTMLElement;
    expect(paragraph.style.breakBefore).toBe('page');
  });

  it('allows long paragraphs to split when both sides have enough lines', () => {
    installRectStub();
    const root = buildRoot(
      '<p data-top="440" data-height="180">Long paragraph with plenty of lines on both sides.</p>'
    );

    applyImageExportPagination(root, 500);

    const paragraph = root.querySelector('p') as HTMLElement;
    expect(paragraph.style.breakBefore).toBe('');
  });

  it('keeps a heading with the first list item when the item would move for widow control', () => {
    installRectStub();
    const root = buildRoot(
      '<h2 data-top="400" data-height="28">List heading</h2>' +
        '<ul><li data-top="440" data-height="80">One list item that straddles the page edge</li></ul>'
    );

    applyImageExportPagination(root, 500);

    expect((root.querySelector('h2') as HTMLElement).style.breakBefore).toBe('page');
    expect((root.querySelector('li') as HTMLElement).style.breakBefore).toBe('');
  });

  it('does not break a heading already at the top of a page', () => {
    installRectStub();
    const root = buildRoot(
      '<h2 data-top="0" data-height="30">Top heading</h2>' +
        '<p data-top="35" data-height="40">Paragraph.</p>'
    );

    applyImageExportPagination(root, 500);

    expect((root.querySelector('h2') as HTMLElement).style.breakBefore).toBe('');
  });
});
