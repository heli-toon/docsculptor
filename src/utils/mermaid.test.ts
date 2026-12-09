import { beforeEach, describe, expect, it, vi } from 'vitest';

const { initializeMock, renderMock } = vi.hoisted(() => ({
  initializeMock: vi.fn(),
  renderMock: vi.fn(async (id: string, source: string) => ({
    svg: `<svg data-diagram="${id}" data-source="${source}"></svg>`,
  })),
}));

vi.mock('mermaid', () => ({
  default: {
    initialize: initializeMock,
    render: renderMock,
  },
}));

import {
  hasMermaidBlocks,
  renderMermaidInElement,
  renderMermaidInHtml,
} from './mermaid';

describe('Mermaid rendering helpers', () => {
  beforeEach(() => {
    initializeMock.mockClear();
    renderMock.mockClear();
  });

  it('detects Mermaid fenced code blocks in processed HTML', () => {
    expect(hasMermaidBlocks('<pre><code class="hljs language-mermaid">graph TD</code></pre>')).toBe(
      true
    );
    expect(hasMermaidBlocks('<pre><code class="language-js">const x = 1</code></pre>')).toBe(false);
  });

  it('replaces mermaid code blocks with rendered SVG and configures the theme', async () => {
    const html = await renderMermaidInHtml(
      '<pre><code class="language-mermaid">graph TD; A-->B</code></pre>',
      { dark: true, fontFamily: 'Inter, sans-serif' }
    );

    expect(html).toContain('class="docsculptor-mermaid"');
    expect(html).toContain('<svg');
    expect(html).not.toContain('language-mermaid');
    expect(initializeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'dark',
        fontFamily: 'Inter, sans-serif',
      })
    );
    expect(renderMock).toHaveBeenCalledWith(expect.any(String), 'graph TD; A-->B');
  });

  it('keeps a readable code fallback when a diagram fails to render', async () => {
    renderMock.mockRejectedValueOnce(new Error('invalid diagram'));

    const container = document.createElement('div');
    container.innerHTML =
      '<pre><code class="language-mermaid">not a real diagram</code></pre>';

    await renderMermaidInElement(container, { dark: false });

    const fallback = container.querySelector('.docsculptor-mermaid-error');
    expect(fallback).not.toBeNull();
    expect(fallback?.textContent).toContain('Mermaid diagram could not be rendered');
    expect(fallback?.querySelector('code')?.textContent).toBe('not a real diagram');
  });
});
