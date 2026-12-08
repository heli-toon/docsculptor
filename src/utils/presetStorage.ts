import {
  createSnapshotFromSettings,
  type DocumentPreset,
} from '../constants/presets';
import type { PdfSettings } from '../types';
import { mergePdfSettings } from './settingsStorage';

export const CUSTOM_PRESETS_STORAGE_KEY = 'docsculptor_custom_presets_v1';
export const MAX_CUSTOM_PRESETS = 20;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function normalizeCustomPreset(raw: unknown): DocumentPreset | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;

  const merged = mergePdfSettings(raw.settings);
  return {
    id: raw.id.trim(),
    name: raw.name.trim().slice(0, 60),
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim().slice(0, 120)
        : 'Custom preset',
    isBuiltIn: false,
    settings: createSnapshotFromSettings(merged),
  };
}

export function loadCustomPresets(): DocumentPreset[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeCustomPreset)
      .filter((preset): preset is DocumentPreset => preset !== null)
      .slice(0, MAX_CUSTOM_PRESETS);
  } catch (error) {
    console.error('Failed to load custom presets:', error);
    return [];
  }
}

function persistCustomPresets(presets: DocumentPreset[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(presets));
    return true;
  } catch (error) {
    console.error('Failed to persist custom presets:', error);
    return false;
  }
}

export function saveCustomPreset(
  name: string,
  settings: PdfSettings,
  description?: string
): { presets: DocumentPreset[]; savedPreset: DocumentPreset | null } {
  const trimmedName = name.trim().slice(0, 60);
  if (!trimmedName) {
    return { presets: loadCustomPresets(), savedPreset: null };
  }

  const existing = loadCustomPresets();
  const slug = trimmedName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'preset';

  const existingIndex = existing.findIndex(
    (preset) => preset.name.toLowerCase() === trimmedName.toLowerCase()
  );

  const nextPreset: DocumentPreset = {
    id:
      existingIndex >= 0
        ? existing[existingIndex].id
        : `custom-${slug}-${Date.now().toString(36)}`,
    name: trimmedName,
    description:
      description?.trim() ||
      `${settings.pageFormat} · ${settings.fontSize.body}px`,
    isBuiltIn: false,
    settings: createSnapshotFromSettings(settings),
  };

  const withoutMatch =
    existingIndex >= 0
      ? existing.filter((_, index) => index !== existingIndex)
      : existing;

  const nextPresets = [nextPreset, ...withoutMatch].slice(0, MAX_CUSTOM_PRESETS);
  if (!persistCustomPresets(nextPresets)) {
    return { presets: existing, savedPreset: null };
  }

  return { presets: nextPresets, savedPreset: nextPreset };
}

export function deleteCustomPreset(id: string): DocumentPreset[] {
  const existing = loadCustomPresets();
  const next = existing.filter((preset) => preset.id !== id);
  persistCustomPresets(next);
  return next;
}
