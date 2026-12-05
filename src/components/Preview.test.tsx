import { render, screen } from '@testing-library/react';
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

    const lightThemeLink = document.getElementById('highlight-theme-light') as HTMLLinkElement | null;
    const darkThemeLink = document.getElementById('highlight-theme-dark') as HTMLLinkElement | null;
    expect(lightThemeLink?.disabled).toBe(true);
    expect(darkThemeLink?.disabled).toBe(false);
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
});
