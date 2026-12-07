import { describe, expect, it, vi } from 'vitest';
import {
  clearDraft,
  clearRecentDocuments,
  DRAFT_STORAGE_KEY,
  loadDraft,
  loadLivePreviewPreference,
  loadRecentDocuments,
  MAX_RECENT_DOCUMENTS,
  RECENT_DOCUMENTS_STORAGE_KEY,
  removeRecentDocument,
  saveDraft,
  saveLivePreviewPreference,
  saveRecentDocument,
} from './documentStorage';
import type { MarkdownFile } from '../types';

const makeFile = (overrides?: Partial<MarkdownFile>): MarkdownFile => ({
  name: 'readme.md',
  content: '# Hello World\n\nBody text.',
  type: 'markdown',
  size: 26,
  lastModified: 1700000000000,
  ...overrides,
});

describe('documentStorage utilities', () => {
  describe('draft persistence', () => {
    it('saves, loads, and clears active draft', () => {
      expect(loadDraft()).toBeNull();

      const file = makeFile();
      expect(saveDraft(file)).toBe(true);
      expect(loadDraft()).toEqual(file);

      clearDraft();
      expect(loadDraft()).toBeNull();
    });

    it('returns null for malformed or incomplete draft JSON', () => {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, '{invalid-json');
      expect(loadDraft()).toBeNull();

      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ name: '', content: 'hi', type: 'markdown' }));
      expect(loadDraft()).toBeNull();

      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ name: 'a.txt', content: 'hi', type: 'pdf' }));
      expect(loadDraft()).toBeNull();
    });
  });

  describe('recent documents history', () => {
    it('saves documents newest-first and deduplicates matching name and type', () => {
      vi.useFakeTimers();
      vi.setSystemTime(1000);
      const first = saveRecentDocument(makeFile({ name: 'first.md', content: '# First' }));
      expect(first.documents).toHaveLength(1);

      vi.setSystemTime(2000);
      saveRecentDocument(makeFile({ name: 'second.md', content: '# Second' }));

      vi.setSystemTime(3000);
      const updated = saveRecentDocument(
        makeFile({ name: 'first.md', content: '# First Updated' }),
        { id: first.savedId ?? undefined }
      );

      expect(updated.documents).toHaveLength(2);
      expect(updated.documents[0].name).toBe('first.md');
      expect(updated.documents[0].content).toBe('# First Updated');
      expect(updated.documents[1].name).toBe('second.md');
      vi.useRealTimers();
    });

    it('caps recent documents to MAX_RECENT_DOCUMENTS', () => {
      vi.useFakeTimers();
      for (let i = 0; i < MAX_RECENT_DOCUMENTS + 3; i++) {
        vi.setSystemTime(1000 + i * 10);
        saveRecentDocument(makeFile({ name: `doc-${i}.md`, content: `# Doc ${i}` }));
      }
      const list = loadRecentDocuments();
      expect(list).toHaveLength(MAX_RECENT_DOCUMENTS);
      expect(list[0].name).toBe(`doc-${MAX_RECENT_DOCUMENTS + 2}.md`);
      expect(list.some((doc) => doc.name === 'doc-0.md')).toBe(false);
      vi.useRealTimers();
    });

    it('skips blank and oversized documents', () => {
      expect(saveRecentDocument(makeFile({ content: '   \n  ' })).savedId).toBeNull();
      expect(
        saveRecentDocument(makeFile({ content: 'x'.repeat(200) }), { maxContentBytes: 50 }).savedId
      ).toBeNull();
      expect(loadRecentDocuments()).toEqual([]);
    });

    it('removes single documents and clears all documents', () => {
      const a = saveRecentDocument(makeFile({ name: 'a.md', content: '# A' }));
      saveRecentDocument(makeFile({ name: 'b.md', content: '# B' }));

      const remaining = removeRecentDocument(a.savedId!);
      expect(remaining).toHaveLength(1);
      expect(remaining[0].name).toBe('b.md');

      clearRecentDocuments();
      expect(loadRecentDocuments()).toEqual([]);
      expect(window.localStorage.getItem(RECENT_DOCUMENTS_STORAGE_KEY)).toBeNull();
    });
  });

  describe('live preview preference', () => {
    it('defaults to true and persists boolean preference', () => {
      expect(loadLivePreviewPreference()).toBe(true);
      saveLivePreviewPreference(false);
      expect(loadLivePreviewPreference()).toBe(false);
      saveLivePreviewPreference(true);
      expect(loadLivePreviewPreference()).toBe(true);
    });
  });
});
