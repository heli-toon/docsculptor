import React, { useEffect, useRef, useState } from 'react';
import type { RecentDocument } from '../types';

interface RecentDocumentsMenuProps {
  documents: RecentDocument[];
  activeDocumentId?: string | null;
  onRestore: (doc: RecentDocument) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
}

function formatRelativeTime(timestamp: number): string {
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 45) return 'Just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export const RecentDocumentsMenu: React.FC<RecentDocumentsMenuProps> = ({
  documents,
  activeDocumentId,
  onRestore,
  onRemove,
  onClearAll,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label="Recent Documents"
        title="Recent Documents"
        className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-sm transition-colors cursor-pointer ${
          isOpen
            ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border-blue-300 dark:border-blue-700'
            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700'
        }`}
      >
        <i className="bi bi-clock-history" aria-hidden="true" />
        <span className="hidden sm:inline">Recent</span>
        {documents.length > 0 && (
          <span className="inline-flex items-center justify-center min-w-5 h-5 px-1 text-xs font-semibold rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
            {documents.length}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="region"
          aria-label="Recent Documents"
          className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-xl z-50 overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100 dark:border-gray-800">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Recent Documents
            </span>
            {documents.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setIsOpen(false);
                }}
                className="text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>

          {documents.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
              <i className="bi bi-clock-history text-2xl block mb-2 opacity-50" aria-hidden="true" />
              <p className="font-medium text-gray-700 dark:text-gray-300">No recent documents</p>
              <p className="text-xs mt-1">
                Documents you upload or edit are saved here automatically.
              </p>
            </div>
          ) : (
            <ul className="max-h-80 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
              {documents.map((doc) => {
                const isActive = doc.id === activeDocumentId;
                return (
                  <li
                    key={doc.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                      isActive
                        ? 'bg-blue-50/70 dark:bg-blue-900/20'
                        : 'hover:bg-gray-50 dark:hover:bg-gray-800/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onRestore(doc);
                        setIsOpen(false);
                      }}
                      className="flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                          {doc.name}
                        </span>
                        <span
                          className={`shrink-0 px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded ${
                            doc.type === 'markdown'
                              ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300'
                              : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {doc.type === 'markdown' ? 'MD' : 'HTML'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {(doc.size / 1024).toFixed(1)} KB • {formatRelativeTime(doc.savedAt)}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemove(doc.id)}
                      aria-label={`Remove ${doc.name} from recent documents`}
                      title="Remove from recent documents"
                      className="shrink-0 p-1.5 rounded-lg text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors cursor-pointer"
                    >
                      <i className="bi bi-trash3 text-sm" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
