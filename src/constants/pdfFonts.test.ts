import { describe, expect, it } from 'vitest';
import {
  EMBEDDED_FONT_FAMILIES,
  EMBEDDED_FONT_STYLES,
  getEmbeddedFontFamilyId,
} from './pdfFonts';
import {
  BODY_FONT_OPTIONS,
  CODE_FONT_OPTIONS,
  HEADING_FONT_OPTIONS,
} from './fonts';

describe('embedded PDF font registry', () => {
  it('maps every registered font option to an embedded TTF family', () => {
    const allOptions = [...BODY_FONT_OPTIONS, ...HEADING_FONT_OPTIONS, ...CODE_FONT_OPTIONS];

    for (const option of allOptions) {
      const familyId = getEmbeddedFontFamilyId(option.value);
      expect(EMBEDDED_FONT_FAMILIES[familyId]).toBeDefined();
    }
  });

  it('maps sans-serif, serif, and monospace stacks to matching Liberation families', () => {
    expect(getEmbeddedFontFamilyId('Arial, Helvetica, sans-serif')).toBe('liberation-sans');
    expect(getEmbeddedFontFamilyId('"Inter", system-ui, sans-serif')).toBe('inter');
    expect(getEmbeddedFontFamilyId('"Roboto", Arial, sans-serif')).toBe('liberation-sans');
    expect(getEmbeddedFontFamilyId('Georgia, serif')).toBe('liberation-serif');
    expect(getEmbeddedFontFamilyId('"Merriweather", Georgia, serif')).toBe('liberation-serif');
    expect(getEmbeddedFontFamilyId('"JetBrains Mono", monospace')).toBe('liberation-mono');
    expect(getEmbeddedFontFamilyId('"Fira Code", monospace')).toBe('liberation-mono');
  });

  it('registers regular, bold, and italic faces for each family', () => {
    for (const family of Object.values(EMBEDDED_FONT_FAMILIES)) {
      for (const style of EMBEDDED_FONT_STYLES) {
        expect(family.faces[style].fileName).toMatch(/\.ttf$/);
        expect(family.faces[style].url.length).toBeGreaterThan(0);
      }
    }
  });
});
