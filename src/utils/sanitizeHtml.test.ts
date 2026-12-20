import { describe, expect, it } from 'vitest';
import { sanitizeHtml } from './sanitizeHtml';

describe('sanitizeHtml URI handling', () => {
  it('keeps local and relative image sources used by bundled assets', () => {
    const html = sanitizeHtml(
      '<p><img src="/logo.png" alt="Root relative"><img src="./logo.png" alt="Relative"></p>'
    );

    expect(html).toContain('src="/logo.png"');
    expect(html).toContain('src="./logo.png"');
  });

  it('still blocks script URLs and protocol-relative sources', () => {
    const html = sanitizeHtml(
      '<a href="javascript:alert(1)">bad</a><img src="//evil.example/image.png" alt="bad">'
    );

    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('//evil.example');
  });
});
