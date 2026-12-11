import { describe, expect, it } from 'vitest';
import { DEFAULT_PDF_SETTINGS } from './settingsStorage';
import { generateDocxBlob } from './htmlToDocx';

describe('generateDocxBlob', () => {
  it('produces a non-empty Word document from rendered HTML', async () => {
    const blob = await generateDocxBlob(
      '<h1>Project Plan</h1>' +
        '<p>Hello <strong>world</strong> and <em>friends</em> with <code>npm test</code>.</p>' +
        '<ul><li>First item</li><li>Second item<ul><li>Nested item</li></ul></li></ul>' +
        '<table><thead><tr><th>Name</th><th>Value</th></tr></thead>' +
        '<tbody><tr><td>Alpha</td><td>1</td></tr></tbody></table>' +
        '<blockquote class="docsculptor-callout docsculptor-callout-warning">' +
        '<p class="docsculptor-callout-title">Warning</p><p>Be careful.</p></blockquote>',
      'project-plan',
      DEFAULT_PDF_SETTINGS
    );

    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toContain('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(blob.size).toBeGreaterThan(0);
  });

  it('prepends a cover page when enabled', async () => {
    const blob = await generateDocxBlob(
      '<h1>Report</h1><p>Body</p>',
      'report',
      {
        ...DEFAULT_PDF_SETTINGS,
        includeCoverPage: true,
        coverTitle: 'Annual Report',
        coverSubtitle: 'Fiscal Year 2026',
        coverAuthor: 'DocSculptor',
      }
    );

    expect(blob.size).toBeGreaterThan(0);
  });
});
