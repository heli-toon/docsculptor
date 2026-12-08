import { describe, expect, it } from 'vitest';
import {
  BODY_FONT_OPTIONS,
  CODE_FONT_OPTIONS,
  HEADING_FONT_OPTIONS,
} from './fonts';
import {
  BUILT_IN_PRESETS,
  applyPresetToSettings,
  findMatchingPresetId,
} from './presets';
import {
  CUSTOM_PRESETS_STORAGE_KEY,
  deleteCustomPreset,
  loadCustomPresets,
  saveCustomPreset,
} from '../utils/presetStorage';
import { DEFAULT_PDF_SETTINGS } from '../utils/settingsStorage';

describe('Document presets & custom preset storage', () => {
  it('defines all four curated built-in presets with valid font options', () => {
    const names = BUILT_IN_PRESETS.map((preset) => preset.name);
    expect(names).toEqual([
      'Technical Spec',
      'Academic Paper',
      'Minimalist Brief',
      'Resume',
    ]);

    const bodyFonts = new Set(BODY_FONT_OPTIONS.map((opt) => opt.value));
    const headingFonts = new Set(HEADING_FONT_OPTIONS.map((opt) => opt.value));
    const codeFonts = new Set(CODE_FONT_OPTIONS.map((opt) => opt.value));

    for (const preset of BUILT_IN_PRESETS) {
      expect(bodyFonts.has(preset.settings.fonts.body)).toBe(true);
      expect(headingFonts.has(preset.settings.fonts.headings)).toBe(true);
      expect(codeFonts.has(preset.settings.fonts.code)).toBe(true);
    }
  });

  it('applies a preset while preserving exportMode and cover metadata', () => {
    const base = {
      ...DEFAULT_PDF_SETTINGS,
      exportMode: 'text' as const,
      coverTitle: 'Quarterly Thesis',
      coverAuthor: 'Ada Lovelace',
    };

    const academic = BUILT_IN_PRESETS.find((p) => p.id === 'academic-paper')!;
    const updated = applyPresetToSettings(base, academic);

    expect(updated.pageFormat).toBe('Letter');
    expect(updated.margins).toEqual({ top: 25, right: 25, bottom: 25, left: 25 });
    expect(updated.fonts.body).toBe('"Times New Roman", Times, serif');
    expect(updated.fonts.headings).toBe('"Merriweather", Georgia, serif');
    expect(updated.fontSize.body).toBe(12);
    expect(updated.exportMode).toBe('text');
    expect(updated.coverTitle).toBe('Quarterly Thesis');
    expect(updated.coverAuthor).toBe('Ada Lovelace');

    expect(findMatchingPresetId(updated, BUILT_IN_PRESETS)).toBe('academic-paper');
    expect(
      findMatchingPresetId({ ...updated, fontSize: { ...updated.fontSize, body: 16 } }, BUILT_IN_PRESETS)
    ).toBeNull();
  });

  it('saves, loads, and deletes custom presets in localStorage', () => {
    const customSettings = {
      ...DEFAULT_PDF_SETTINGS,
      pageFormat: 'Legal' as const,
      margins: { top: 15, right: 15, bottom: 15, left: 15 },
    };

    const { presets, savedPreset } = saveCustomPreset('Legal Brief', customSettings);
    expect(savedPreset).not.toBeNull();
    expect(presets).toHaveLength(1);
    expect(loadCustomPresets()).toHaveLength(1);
    expect(loadCustomPresets()[0].name).toBe('Legal Brief');
    expect(loadCustomPresets()[0].settings.pageFormat).toBe('Legal');

    // Empty names are ignored
    const emptySave = saveCustomPreset('   ', customSettings);
    expect(emptySave.savedPreset).toBeNull();
    expect(loadCustomPresets()).toHaveLength(1);

    // Deleting removes from storage
    const afterDelete = deleteCustomPreset(savedPreset!.id);
    expect(afterDelete).toHaveLength(0);
    expect(loadCustomPresets()).toHaveLength(0);
  });

  it('handles corrupted localStorage preset data gracefully', () => {
    window.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, '{broken-json');
    expect(loadCustomPresets()).toEqual([]);
  });
});
