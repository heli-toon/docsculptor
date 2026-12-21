import { describe, expect, it } from 'vitest';
import {
  BODY_FONT_OPTIONS,
  CODE_FONT_OPTIONS,
  DEFAULT_FONTS,
  HEADING_FONT_OPTIONS,
  getPdfFontFamily,
} from './fonts';

describe('Font registry', () => {
  it('includes Arial in both Body and Heading font options', () => {
    const bodyArial = BODY_FONT_OPTIONS.find((option) => option.id === 'arial');
    const headingArial = HEADING_FONT_OPTIONS.find((option) => option.id === 'arial');

    expect(bodyArial).toBeDefined();
    expect(bodyArial?.label).toBe('Arial');
    expect(bodyArial?.value).toBe('Arial, Helvetica, sans-serif');
    expect(headingArial).toEqual(bodyArial);
  });

  it('provides curated sans-serif, serif, and monospace font options', () => {
    const bodyCategories = new Set(BODY_FONT_OPTIONS.map((option) => option.category));
    expect(bodyCategories).toEqual(new Set(['sans-serif', 'serif']));

    expect(CODE_FONT_OPTIONS.every((option) => option.category === 'monospace')).toBe(true);
    expect(CODE_FONT_OPTIONS.map((option) => option.label)).toEqual(
      expect.arrayContaining(['Monaco', 'JetBrains Mono', 'Fira Code', 'Source Code Pro', 'Courier New'])
    );
  });

  it('uses bundled Inter by default for body and headings while keeping System Sans available', () => {
    expect(DEFAULT_FONTS.body).toBe('"Inter", system-ui, sans-serif');
    expect(DEFAULT_FONTS.headings).toBe('"Inter", system-ui, sans-serif');

    const systemSansBody = BODY_FONT_OPTIONS.find((option) => option.id === 'system-sans');
    const systemSansHeading = HEADING_FONT_OPTIONS.find((option) => option.id === 'system-sans');
    expect(systemSansBody?.label).toBe('System Sans');
    expect(systemSansBody?.value).toBe('system-ui, sans-serif');
    expect(systemSansHeading).toEqual(systemSansBody);

    expect(BODY_FONT_OPTIONS.some((option) => option.value === DEFAULT_FONTS.body)).toBe(true);
    expect(HEADING_FONT_OPTIONS.some((option) => option.value === DEFAULT_FONTS.headings)).toBe(true);
    expect(CODE_FONT_OPTIONS.some((option) => option.value === DEFAULT_FONTS.code)).toBe(true);
  });

  it('maps registry and fallback CSS font stacks to jsPDF built-in families', () => {
    expect(getPdfFontFamily('Arial, Helvetica, sans-serif')).toBe('helvetica');
    expect(getPdfFontFamily('"Merriweather", Georgia, serif')).toBe('times');
    expect(getPdfFontFamily('"JetBrains Mono", monospace')).toBe('courier');

    expect(getPdfFontFamily('Custom Sans, sans-serif')).toBe('helvetica');
    expect(getPdfFontFamily('Palatino, serif')).toBe('times');
    expect(getPdfFontFamily('Consolas, monospace')).toBe('courier');
    expect(getPdfFontFamily('UnknownFont', 'times')).toBe('times');
  });
});
