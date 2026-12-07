import type { MarkdownFile, RecentDocument } from '../types';

export const DRAFT_STORAGE_KEY = 'docsculptor_draft';
export const RECENT_DOCUMENTS_STORAGE_KEY = 'docsculptor_recent_documents_v1';
export const LIVE_PREVIEW_STORAGE_KEY = 'docsculptor_live_preview_v1';

export const MAX_RECENT_DOCUMENTS = 10;
export const MAX_SINGLE_RECENT_DOCUMENT_BYTES = 512 * 1024; // 512 KB per document
export const MAX_TOTAL_RECENT_STORAGE_BYTES = 2 * 1024 * 1024; // 2 MB total recent history cap

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isValidDocumentType = (value: unknown): value is 'markdown' | 'html' =>
  value === 'markdown' || value === 'html';

export function getContentByteSize(content: string): number {
  return new Blob([content]).size;
}

function normalizeMarkdownFile(raw: unknown): MarkdownFile | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;
  if (typeof raw.content !== 'string') return null;
  if (!isValidDocumentType(raw.type)) return null;

  const size =
    typeof raw.size === 'number' && Number.isFinite(raw.size) && raw.size >= 0
      ? raw.size
      : getContentByteSize(raw.content);

  const lastModified =
    typeof raw.lastModified === 'number' && Number.isFinite(raw.lastModified)
      ? raw.lastModified
      : Date.now();

  return {
    name: raw.name,
    content: raw.content,
    type: raw.type,
    size,
    lastModified,
  };
}

function normalizeRecentDocument(raw: unknown): RecentDocument | null {
  const file = normalizeMarkdownFile(raw);
  if (!file || !isRecord(raw)) return null;
  if (!file.content.trim()) return null;

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id
      : `${file.type}:${file.name.toLowerCase()}`;

  const savedAt =
    typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt)
      ? raw.savedAt
      : file.lastModified;

  return {
    id,
    ...file,
    savedAt,
  };
}

/**
 * Loads the last active draft from localStorage.
 */
export function loadDraft(): MarkdownFile | null {
  if (typeof window === 'undefined') return null;

  try {
    const saved = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!saved) return null;
    return normalizeMarkdownFile(JSON.parse(saved));
  } catch (error) {
    console.error('Failed to load draft:', error);
    return null;
  }
}

/**
 * Persists the active draft to localStorage. Returns false if storage failed.
 */
export function saveDraft(file: MarkdownFile): boolean {
  if (typeof window === 'undefined') return false;

  try {
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(file));
    return true;
  } catch (error) {
    console.error('Failed to save draft:', error);
    return false;
  }
}

/**
 * Removes the saved active draft from localStorage.
 */
export function clearDraft(): void {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch (error) {
    console.error('Failed to clear draft:', error);
  }
}

/**
 * Loads the persisted recent documents list sorted newest-first.
 */
export function loadRecentDocuments(): RecentDocument[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem(RECENT_DOCUMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map(normalizeRecentDocument)
      .filter((doc): doc is RecentDocument => doc !== null)
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(0, MAX_RECENT_DOCUMENTS);
  } catch (error) {
    console.error('Failed to load recent documents:', error);
    return [];
  }
}

function persistRecentDocuments(documents: RecentDocument[]): RecentDocument[] {
  if (typeof window === 'undefined') return documents;

  const trimmed = [...documents].slice(0, MAX_RECENT_DOCUMENTS);

  // Enforce aggregate byte budget by evicting oldest documents first
  while (trimmed.length > 0) {
    const serialized = JSON.stringify(trimmed);
    const exceedsTotalCap =
      trimmed.length > 1 && getContentByteSize(serialized) > MAX_TOTAL_RECENT_STORAGE_BYTES;

    if (exceedsTotalCap) {
      trimmed.pop();
      continue;
    }

    try {
      window.localStorage.setItem(RECENT_DOCUMENTS_STORAGE_KEY, serialized);
      return trimmed;
    } catch (error) {
      if (trimmed.length === 1) {
        console.error('Failed to persist recent documents:', error);
        return [];
      }
      // Evict oldest entry and retry on QuotaExceededError
      trimmed.pop();
    }
  }

  try {
    window.localStorage.removeItem(RECENT_DOCUMENTS_STORAGE_KEY);
  } catch {
    // Ignore cleanup errors
  }
  return [];
}

/**
 * Adds or updates a document in recent history, returning the updated list.
 * Oversized or blank documents are skipped so localStorage remains healthy.
 */
export function saveRecentDocument(
  file: MarkdownFile,
  options?: { id?: string; maxContentBytes?: number }
): { documents: RecentDocument[]; savedId: string | null } {
  const existing = loadRecentDocuments();
  if (!file.name.trim() || !file.content.trim()) {
    return { documents: existing, savedId: null };
  }

  const maxBytes = options?.maxContentBytes ?? MAX_SINGLE_RECENT_DOCUMENT_BYTES;
  const contentBytes = getContentByteSize(file.content);
  if (contentBytes > maxBytes) {
    return { documents: existing, savedId: null };
  }

  const now = Date.now();
  const normalizedKey = `${file.type}:${file.name.toLowerCase()}`;
  const targetId = options?.id;

  const matchedIndex = existing.findIndex((item) =>
    targetId
      ? item.id === targetId
      : `${item.type}:${item.name.toLowerCase()}` === normalizedKey
  );

  const id =
    matchedIndex >= 0
      ? existing[matchedIndex].id
      : targetId || `doc-${now}-${Math.random().toString(36).slice(2, 8)}`;

  const entry: RecentDocument = {
    id,
    name: file.name,
    content: file.content,
    type: file.type,
    size: file.size || contentBytes,
    lastModified: file.lastModified || now,
    savedAt: now,
  };

  // Also deduplicate any other item sharing the same name+type
  const filtered = existing.filter(
    (item) => item.id !== id && `${item.type}:${item.name.toLowerCase()}` !== normalizedKey
  );

  const next = persistRecentDocuments([entry, ...filtered]);
  return { documents: next, savedId: next.some((d) => d.id === id) ? id : null };
}

/**
 * Removes a single document from recent history by ID.
 */
export function removeRecentDocument(id: string): RecentDocument[] {
  const existing = loadRecentDocuments();
  const next = existing.filter((doc) => doc.id !== id);
  if (next.length === 0) {
    clearRecentDocuments();
    return [];
  }
  return persistRecentDocuments(next);
}

/**
 * Clears all recent documents from localStorage.
 */
export function clearRecentDocuments(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RECENT_DOCUMENTS_STORAGE_KEY);
  } catch (error) {
    console.error('Failed to clear recent documents:', error);
  }
}

export function loadLivePreviewPreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(LIVE_PREVIEW_STORAGE_KEY);
    if (saved === null) return true;
    return saved === 'true';
  } catch {
    return true;
  }
}

export function saveLivePreviewPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LIVE_PREVIEW_STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}
