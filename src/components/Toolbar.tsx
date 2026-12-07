import React, { useState } from 'react';
import { ThemeToggle } from './ThemeToggle';
import { RecentDocumentsMenu } from './RecentDocumentsMenu';
import type { MarkdownFile, RecentDocument } from '../types';

interface ToolbarProps {
  currentFile: MarkdownFile | null;
  onExport: () => void;
  onRenameFile?: (newBaseName: string) => void;
  onSettingsToggle: () => void;
  isExporting: boolean;
  exportProgress: number;
  settingsOpen: boolean;
  canExport: boolean; // NEW: allow export when preview exists
  recentDocuments?: RecentDocument[];
  activeRecentId?: string | null;
  onRestoreRecent?: (doc: RecentDocument) => void;
  onRemoveRecent?: (id: string) => void;
  onClearRecent?: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  currentFile,
  onExport,
  onRenameFile,
  onSettingsToggle,
  isExporting,
  exportProgress,
  settingsOpen,
  canExport,
  recentDocuments,
  activeRecentId,
  onRestoreRecent,
  onRemoveRecent,
  onClearRecent,
}) => {
  const [editing, setEditing] = useState<{ fileKey: string; value: string } | null>(null);

  const isEditingName = !!(currentFile && editing && editing.fileKey === currentFile.name);

  const startEditing = () => {
    if (!currentFile || !onRenameFile) return;
    const baseName = currentFile.name.replace(/\.(md|markdown|html|htm)$/i, '');
    setEditing({ fileKey: currentFile.name, value: baseName });
  };

  const commitRename = () => {
    if (!isEditingName || !editing) return;
    const trimmed = editing.value.trim();
    setEditing(null);
    if (trimmed && onRenameFile) {
      onRenameFile(trimmed);
    }
  };

  const cancelEditing = () => {
    setEditing(null);
  };

  return (
    <div
      data-print-hide
      className="flex items-center justify-between p-4 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700"
    >
      <div className="flex items-center gap-4 min-w-0">
        <div className="flex items-center space-x-2 shrink-0">
          <img
            src="/logo.png"
            alt="DocSculptor logo"
            className="w-8 h-8 object-contain shrink-0"
          />
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
            DocSculptor
          </h1>
        </div>
        {currentFile && (
          <div className="hidden md:flex items-center space-x-2 text-sm text-gray-500 dark:text-gray-400 min-w-0">
            <span>•</span>
            {isEditingName && editing ? (
              <input
                type="text"
                value={editing.value}
                onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitRename();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    cancelEditing();
                  }
                }}
                autoFocus
                aria-label="Document filename"
                className="px-2 py-0.5 text-sm rounded border border-blue-500 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none w-52"
              />
            ) : onRenameFile ? (
              <button
                type="button"
                onClick={startEditing}
                title="Click to rename document"
                className="group inline-flex items-center space-x-1.5 rounded px-1.5 py-0.5 -mx-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-800 dark:hover:text-gray-200 transition-colors cursor-pointer min-w-0"
              >
                <span className="truncate max-w-[200px] lg:max-w-[300px]">{currentFile.name}</span>
                <i className="bi bi-pencil text-xs opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </button>
            ) : (
              <span className="truncate max-w-[200px] lg:max-w-[300px]">{currentFile.name}</span>
            )}
            <span className="shrink-0">•</span>
            <span className="shrink-0">{(currentFile.size / 1024).toFixed(1)} KB</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {recentDocuments && onRestoreRecent && onRemoveRecent && onClearRecent && (
          <RecentDocumentsMenu
            documents={recentDocuments}
            activeDocumentId={activeRecentId}
            onRestore={onRestoreRecent}
            onRemove={onRemoveRecent}
            onClearAll={onClearRecent}
          />
        )}

        <button
          onClick={onSettingsToggle}
          data-settings-trigger
          className={`p-2 rounded-lg border transition-all duration-200 cursor-pointer ${
            settingsOpen
              ? 'bg-blue-500 text-white border-blue-500'
              : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
          title="Export Settings"
        >
          <i className="bi bi-gear" />
        </button>

        <button
          onClick={onExport}
          disabled={!canExport || isExporting}
          aria-label="Export PDF"
          className={`
            px-3 sm:px-4 py-2 rounded-lg font-medium transition-all duration-200 flex items-center gap-2 cursor-pointer
            ${canExport && !isExporting
              ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md hover:shadow-lg transform hover:scale-105'
              : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
            }
          `}
          title={canExport ? 'Export to PDF' : 'Paste or upload content first'}
        >
          {isExporting ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
              <span>{exportProgress}%</span>
            </>
          ) : (
            <>
              <i className="bi bi-download" />
              <span className="hidden sm:inline">Export PDF</span>
            </>
          )}
        </button>

        <ThemeToggle />
      </div>
    </div>
  );
};