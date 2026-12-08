import React, { useEffect, useMemo, useRef } from 'react';
import {
  applyMarkdownFormat,
  computeDocumentStats,
  type MarkdownFormatAction,
} from '../utils/markdownEditor';

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export const LIVE_PREVIEW_DEBOUNCE_MS = 280;

interface PasteInputProps {
  content: string;
  type: 'markdown' | 'html';
  onChange: (content: string, type: 'markdown' | 'html') => void;
  onPreview: (content: string, type: 'markdown' | 'html') => void;
  onClear: () => void;
  livePreview: boolean;
  onLivePreviewChange: (enabled: boolean) => void;
  autoSaveStatus?: AutoSaveStatus;
  isProcessing?: boolean;
}

interface ToolbarAction {
  action: MarkdownFormatAction;
  label: string;
  icon: string;
  shortLabel?: string;
}

const FORMAT_ACTIONS: ToolbarAction[] = [
  { action: 'bold', label: 'Bold', icon: 'bi-type-bold' },
  { action: 'italic', label: 'Italic', icon: 'bi-type-italic' },
  { action: 'heading', label: 'Heading', icon: 'bi-type-h2' },
  { action: 'codeBlock', label: 'Code Block', icon: 'bi-code-slash' },
  { action: 'link', label: 'Link', icon: 'bi-link-45deg' },
  { action: 'table', label: 'Table', icon: 'bi-table' },
  { action: 'hr', label: 'Horizontal Rule', icon: 'bi-hr' },
  { action: 'pageBreak', label: 'Page Break', icon: 'bi-file-earmark-break' },
];

export const PasteInput: React.FC<PasteInputProps> = ({
  content,
  type,
  onChange,
  onPreview,
  onClear,
  livePreview,
  onLivePreviewChange,
  autoSaveStatus = 'idle',
  isProcessing,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);

  const stats = useMemo(() => computeDocumentStats(content), [content]);

  const cancelPendingPreview = () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cancelPendingPreview();
    };
  }, []);

  useEffect(() => {
    if (pendingSelectionRef.current && textareaRef.current) {
      const { start, end } = pendingSelectionRef.current;
      pendingSelectionRef.current = null;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(start, end);
    }
  }, [content]);

  const scheduleLivePreview = (nextContent: string, nextType: 'markdown' | 'html') => {
    cancelPendingPreview();
    if (!livePreview) return;

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      onPreview(nextContent, nextType);
    }, LIVE_PREVIEW_DEBOUNCE_MS);
  };

  const handleContentChange = (nextContent: string) => {
    onChange(nextContent, type);
    scheduleLivePreview(nextContent, type);
  };

  const handleTypeChange = (nextType: 'markdown' | 'html') => {
    if (nextType === type) return;
    onChange(content, nextType);
    scheduleLivePreview(content, nextType);
  };

  const handleLivePreviewToggle = (enabled: boolean) => {
    onLivePreviewChange(enabled);
    if (!enabled) {
      cancelPendingPreview();
      return;
    }
    if (content.trim()) {
      cancelPendingPreview();
      onPreview(content, type);
    }
  };

  const handleFormat = (action: MarkdownFormatAction) => {
    if (type !== 'markdown') return;
    const textarea = textareaRef.current;
    const start = textarea ? textarea.selectionStart : content.length;
    const end = textarea ? textarea.selectionEnd : content.length;

    const result = applyMarkdownFormat(content, start, end, action);
    pendingSelectionRef.current = {
      start: result.selectionStart,
      end: result.selectionEnd,
    };
    onChange(result.nextValue, type);
    scheduleLivePreview(result.nextValue, type);
  };

  const handlePreview = () => {
    if (!content.trim()) return;
    cancelPendingPreview();
    onPreview(content, type);
  };

  const handleClear = () => {
    cancelPendingPreview();
    onClear();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          Document Editor
        </h3>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={livePreview}
              onChange={(e) => handleLivePreviewToggle(e.target.checked)}
              aria-label="Live Preview"
              className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
              Live Preview
            </span>
          </label>

          <div className="h-4 w-px bg-gray-200 dark:bg-gray-700" aria-hidden="true" />

          <div className="flex items-center space-x-2">
            <label className="inline-flex items-center space-x-1 cursor-pointer">
              <input
                type="radio"
                name="pasteType"
                value="markdown"
                checked={type === 'markdown'}
                onChange={() => handleTypeChange('markdown')}
              />
              <span className="text-gray-600 dark:text-gray-300">Markdown</span>
            </label>
            <label className="inline-flex items-center space-x-1 cursor-pointer">
              <input
                type="radio"
                name="pasteType"
                value="html"
                checked={type === 'html'}
                onChange={() => handleTypeChange('html')}
              />
              <span className="text-gray-600 dark:text-gray-300">HTML</span>
            </label>
          </div>
        </div>
      </div>

      {/* Compact Markdown formatting toolbar */}
      <div
        role="toolbar"
        aria-label="Markdown formatting"
        className="flex flex-wrap items-center gap-1 p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/70"
      >
        {FORMAT_ACTIONS.map((item) => (
          <button
            key={item.action}
            type="button"
            onClick={() => handleFormat(item.action)}
            disabled={type !== 'markdown'}
            aria-label={item.label}
            title={
              type === 'markdown'
                ? item.label
                : `${item.label} (available in Markdown mode)`
            }
            className={`inline-flex items-center justify-center px-2 py-1 rounded text-xs font-medium transition-colors ${
              type === 'markdown'
                ? 'text-gray-700 dark:text-gray-200 hover:bg-white dark:hover:bg-gray-700 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer'
                : 'text-gray-400 dark:text-gray-600 cursor-not-allowed'
            }`}
          >
            <i className={`bi ${item.icon} text-sm`} aria-hidden="true" />
          </button>
        ))}

        {type === 'html' && (
          <span className="ml-auto px-2 text-xs text-gray-500 dark:text-gray-400">
            HTML mode
          </span>
        )}
      </div>

      <textarea
        ref={textareaRef}
        aria-label="Document editor"
        value={content}
        onChange={(e) => handleContentChange(e.target.value)}
        placeholder={
          type === 'markdown'
            ? '# Write or paste your Markdown here...'
            : '<!-- Write or paste your HTML here... -->'
        }
        className="w-full h-64 min-h-40 p-3 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 font-mono text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-blue-500"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          <span data-testid="document-stats">
            {stats.words} {stats.words === 1 ? 'word' : 'words'} · {stats.characters}{' '}
            {stats.characters === 1 ? 'char' : 'chars'} · {stats.readingTimeLabel}
          </span>

          {autoSaveStatus !== 'idle' && (
            <>
              <span aria-hidden="true">•</span>
              <span
                data-testid="autosave-status"
                className={
                  autoSaveStatus === 'error'
                    ? 'text-red-600 dark:text-red-400'
                    : autoSaveStatus === 'saving'
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-green-600 dark:text-green-400'
                }
              >
                {autoSaveStatus === 'saving'
                  ? 'Saving…'
                  : autoSaveStatus === 'saved'
                  ? 'Auto-saved'
                  : 'Auto-save failed'}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handleClear}
            disabled={!content}
            className={`px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-700 ${
              content
                ? 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer'
                : 'text-gray-400 dark:text-gray-600 cursor-not-allowed'
            }`}
          >
            Clear
          </button>
          <button
            type="button"
            onClick={handlePreview}
            disabled={!content.trim() || !!isProcessing}
            className={`px-3 py-2 text-sm rounded-lg font-medium ${
              !content.trim() || isProcessing
                ? 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer'
            }`}
          >
            {isProcessing ? 'Processing…' : 'Preview'}
          </button>
        </div>
      </div>
    </div>
  );
};
