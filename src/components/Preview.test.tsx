import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PDF_SETTINGS } from '../utils/settingsStorage';
import { Preview } from './Preview';

describe('Preview component', () => {
  it('renders <hr> dividers with visible dark-mode contrast rules', () => {
    document.documentElement.classList.add('dark');

    const { container } = render(
      <Preview
        content="<p>Section One</p><hr /><p>Section Two</p>"
        isProcessing={false}
        settings={DEFAULT_PDF_SETTINGS}
      />
    );

    const hr = container.querySelector('.preview-content hr');
    expect(hr).toBeInTheDocument();

    const styleTag = container.querySelector('style');
    expect(styleTag?.textContent).toContain('.preview-content hr');
    expect(styleTag?.textContent).toContain('border-top: 2px solid #d1d5db;');
    expect(styleTag?.textContent).toContain('.dark .preview-content hr');
    expect(styleTag?.textContent).toContain('border-top-color: #4b5563;');

    const darkThemeStyle = container.querySelector(
      '[data-testid="highlight-theme-dark"]'
    ) as HTMLStyleElement | null;
    expect(darkThemeStyle).toBeInTheDocument();
    expect(document.getElementById('highlight-theme-light')).toBeNull();
    expect(document.getElementById('katex-styles')).toBeNull();
  });

  it('self-hosts preview assets without injecting external CDN links', () => {
    document.documentElement.classList.remove('dark');

    const { container } = render(
      <Preview
        content="<pre><code class='hljs language-ts'>const x = 1;</code></pre>"
        isProcessing={false}
        settings={DEFAULT_PDF_SETTINGS}
      />
    );

    expect(container.querySelector('[data-testid="highlight-theme-dark"]')).toBeNull();
    expect(document.querySelector('link[href*="cdn"]')).toBeNull();
  });

  it('injects callout, mermaid, and footnote styles into the preview stylesheet', () => {
    const { container } = render(
      <Preview
        content={
          '<blockquote class="docsculptor-callout docsculptor-callout-warning">' +
          '<p class="docsculptor-callout-title">Warning</p><p>Body</p></blockquote>' +
          '<div class="docsculptor-mermaid"><svg></svg></div>' +
          '<section class="footnotes"><h2>Footnotes</h2><ol><li>Note</li></ol></section>'
        }
        isProcessing={false}
        settings={DEFAULT_PDF_SETTINGS}
      />
    );

    const styleTag = container.querySelector('style');
    expect(styleTag?.textContent).toContain('.preview-content .docsculptor-callout-');
    expect(styleTag?.textContent).toContain('.docsculptor-callout-warning');
    expect(styleTag?.textContent).toContain('border-left-color: #d97706;');
    expect(styleTag?.textContent).toContain('.preview-content .docsculptor-mermaid');
    expect(styleTag?.textContent).toContain('.preview-content .footnotes');
  });

  it('renders markdown typography with explicit preview styles', () => {
    const { container } = render(
      <Preview
        content={
          '<ul><li>One<ul><li>Nested</li></ul></li></ul>' +
          '<ol><li>First</li></ol>' +
          '<blockquote><p>Quote</p></blockquote>' +
          '<p><a href="https://example.com">Link</a> and <code>inline()</code></p>' +
          '<pre><code class="hljs">const x = 1;</code></pre>' +
          '<h1>H1</h1><h2>H2</h2><h3>H3</h3><h4>H4</h4><h5>H5</h5><h6>H6</h6>'
        }
        isProcessing={false}
        settings={DEFAULT_PDF_SETTINGS}
      />
    );

    const contentRoot = container.querySelector('.preview-content');
    expect(contentRoot).toBeInTheDocument();
    expect(contentRoot).not.toHaveClass('prose');
    expect(contentRoot).not.toHaveClass('prose-lg');

    const styleText = container.querySelector('style')?.textContent ?? '';
    expect(styleText).toContain('.preview-content ul {');
    expect(styleText).toContain('list-style: disc outside;');
    expect(styleText).toContain('.preview-content ol {');
    expect(styleText).toContain('list-style: decimal outside;');
    expect(styleText).toContain('.preview-content .task-list-item');
    expect(styleText).toContain('.preview-content blockquote {');
    expect(styleText).toContain('border-left: 4px solid #3b82f6;');
    expect(styleText).toContain('.preview-content a {');
    expect(styleText).toContain('text-decoration: underline;');
    expect(styleText).toContain('.preview-content code {');
    expect(styleText).toContain('background-color: #eff6ff;');
    expect(styleText).toContain('.preview-content pre {');
    expect(styleText).toContain('border-radius: 0.75rem;');
    expect(styleText).toContain('.dark .preview-content blockquote');
    expect(styleText).toContain('.dark .preview-content a');
    expect(styleText).toContain('.dark .preview-content code');
  });

  it('defines a distinct size and weight for every heading level', () => {
    const { container } = render(
      <Preview
        content="<h1>H1</h1><h2>H2</h2><h3>H3</h3><h4>H4</h4><h5>H5</h5><h6>H6</h6>"
        isProcessing={false}
        settings={DEFAULT_PDF_SETTINGS}
      />
    );

    const styleText = container.querySelector('style')?.textContent ?? '';
    const h1Size = DEFAULT_PDF_SETTINGS.fontSize.headings;
    const expectedSizes = [
      h1Size,
      h1Size * 0.88,
      h1Size * 0.78,
      Math.max(DEFAULT_PDF_SETTINGS.fontSize.body * 1.2, h1Size * 0.68),
      Math.max(DEFAULT_PDF_SETTINGS.fontSize.body * 1.08, h1Size * 0.6),
      Math.max(DEFAULT_PDF_SETTINGS.fontSize.body, h1Size * 0.54),
    ];

    expectedSizes.forEach((size, index) => {
      expect(styleText).toContain(`.preview-content h${index + 1} {`);
      expect(styleText).toContain(`font-size: ${size}px;`);
    });

    expect(styleText).toContain('.preview-content h5 {');
    expect(styleText).toContain('font-weight: 600;');
    expect(styleText).toContain('font-family: "Inter", system-ui, sans-serif;');
    expect(styleText).toContain('font-family: Monaco, monospace;');
  });

  it('injects configured body, heading, and code fonts into preview styles', () => {
    const { container } = render(
      <Preview
        content="<h1>Heading</h1><p>Body text</p><pre><code>const x = 1;</code></pre>"
        isProcessing={false}
        settings={{
          ...DEFAULT_PDF_SETTINGS,
          fonts: {
            body: 'Arial, Helvetica, sans-serif',
            headings: '"Merriweather", Georgia, serif',
            code: '"JetBrains Mono", monospace',
          },
          fontSize: {
            body: 16,
            headings: 32,
            code: 13,
          },
        }}
      />
    );

    const styleTag = container.querySelector('style');
    expect(styleTag?.textContent).toContain('font-family: Arial, Helvetica, sans-serif;');
    expect(styleTag?.textContent).toContain('font-family: "Merriweather", Georgia, serif;');
    expect(styleTag?.textContent).toContain('font-family: "JetBrains Mono", monospace;');
    expect(styleTag?.textContent).toContain('font-size: 13px;');
  });

  it('shows empty state when content is empty', () => {
    render(
      <Preview
        content=""
        isProcessing={false}
        settings={DEFAULT_PDF_SETTINGS}
      />
    );

    expect(screen.getByText('Preview will appear here')).toBeInTheDocument();
  });

  it('toggles Page View frame reflecting pageFormat, orientation, and margins', () => {
    const { rerender } = render(
      <Preview
        content="<h1>Title</h1><div class='docsculptor-page-break' role='separator' aria-label='Page break'></div><p>Page 2</p>"
        isProcessing={false}
        settings={{
          ...DEFAULT_PDF_SETTINGS,
          pageFormat: 'Letter',
          orientation: 'landscape',
          margins: { top: 25, right: 20, bottom: 25, left: 20 },
        }}
      />
    );

    const toggleButton = screen.getByRole('button', { name: 'Page View' });
    expect(toggleButton).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByTestId('preview-page-frame')).not.toBeInTheDocument();
    expect(screen.getByRole('separator', { name: 'Page break' })).toBeInTheDocument();

    fireEvent.click(toggleButton);
    expect(toggleButton).toHaveAttribute('aria-pressed', 'true');

    const frame = screen.getByTestId('preview-page-frame');
    expect(frame).toBeInTheDocument();
    expect(frame.style.paddingTop).toBe('25mm');
    expect(frame.style.paddingRight).toBe('20mm');
    expect(frame.style.paddingBottom).toBe('25mm');
    expect(frame.style.paddingLeft).toBe('20mm');
    expect(screen.getByTestId('page-view-badge')).toHaveTextContent(
      'Letter · Landscape (279.4 × 215.9 mm) · Margins 25/20/25/20 mm'
    );

    rerender(
      <Preview
        content="<h1>Title</h1>"
        isProcessing={false}
        settings={{
          ...DEFAULT_PDF_SETTINGS,
          pageFormat: 'A4',
          orientation: 'portrait',
          margins: { top: 12, right: 14, bottom: 12, left: 14 },
        }}
      />
    );

    const updatedFrame = screen.getByTestId('preview-page-frame');
    expect(updatedFrame.style.paddingTop).toBe('12mm');
    expect(updatedFrame.style.paddingRight).toBe('14mm');
    expect(updatedFrame.style.paddingBottom).toBe('12mm');
    expect(updatedFrame.style.paddingLeft).toBe('14mm');
    expect(screen.getByTestId('page-view-badge')).toHaveTextContent(
      'A4 · Portrait (210 × 297 mm) · Margins 12/14/12/14 mm'
    );
  });
});
