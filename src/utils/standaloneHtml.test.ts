import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PDF_SETTINGS } from './settingsStorage';
import {
  buildStandaloneHtml,
  resetStandaloneAssetCache,
} from './standaloneHtml';

beforeEach(() => {
  resetStandaloneAssetCache();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new Error('asset fetch disabled in test');
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('buildStandaloneHtml', () => {
  it('embeds typography, KaTeX, and highlight styles in a single document', async () => {
    const html = await buildStandaloneHtml({
      title: 'Quarterly <Review>',
      htmlContent:
        '<h1>Quarterly Review</h1><p>Body copy</p>' +
        '<pre><code class="hljs language-js">const answer = 42;</code></pre>' +
        '<p><span class="katex">E = mc^2</span></p>',
      settings: DEFAULT_PDF_SETTINGS,
    });

    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('<title>Quarterly &lt;Review&gt;</title>');
    expect(html).toContain('class="docsculptor-export-page"');
    expect(html).toContain(`font-family: ${DEFAULT_PDF_SETTINGS.fonts.body}`);
    expect(html).toContain('@page');
    expect(html).toContain('.katex');
    expect(html).toContain('const answer = 42;');
  });

  it('sanitizes unsafe markup before embedding content', async () => {
    const html = await buildStandaloneHtml({
      title: 'Safety',
      htmlContent:
        '<p onclick="alert(1)">Safe</p><script>window.evil = true;</script>' +
        '<a href="javascript:alert(1)">bad link</a>',
      settings: DEFAULT_PDF_SETTINGS,
    });

    expect(html).not.toContain('<script');
    expect(html).not.toContain('onclick');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('Safe');
  });
});
