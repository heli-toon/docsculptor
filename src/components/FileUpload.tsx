import React, { useCallback, useRef, useState } from 'react';
import type {
  BatchItemStatus,
  BatchItemUpdate,
  BatchQueueEntry,
  MarkdownFile,
} from '../types';
import type { ShowToastOptions } from '../hooks/useToast';

export interface BatchExportHandlers {
  onItemUpdate: (id: string, update: BatchItemUpdate) => void;
  onProgress: (completed: number, total: number, currentPercent: number) => void;
}

export interface BatchExportOutcome {
  succeeded: number;
  failed: number;
}

interface FileUploadProps {
  onFileSelect: (file: MarkdownFile) => void;
  currentFile: MarkdownFile | null;
  onBatchExport?: (
    entries: BatchQueueEntry[],
    handlers: BatchExportHandlers
  ) => Promise<BatchExportOutcome>;
  onNotify?: (options: ShowToastOptions) => void;
}

interface QueueEntry extends BatchQueueEntry {
  status: BatchItemStatus;
  progress: number;
  error?: string;
}

const VALID_EXTENSIONS = ['.md', '.markdown', '.html', '.htm'];

function getExtension(fileName: string): string {
  const lower = fileName.toLowerCase();
  return lower.substring(lower.lastIndexOf('.'));
}

function getValidationError(file: File): string | null {
  if (!VALID_EXTENSIONS.includes(getExtension(file.name))) {
    return 'Please select a Markdown (.md) or HTML (.html) file';
  }

  if (file.size > 10 * 1024 * 1024) {
    return 'File size must be less than 10MB';
  }

  return null;
}

function readFileAsMarkdownFile(file: File): Promise<MarkdownFile> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const extension = getExtension(file.name);
      resolve({
        name: file.name,
        content: String(event.target?.result ?? ''),
        type: extension === '.html' || extension === '.htm' ? 'html' : 'markdown',
        size: file.size,
        lastModified: file.lastModified,
      });
    };
    reader.onerror = () => reject(reader.error ?? new Error('Error reading file'));
    reader.readAsText(file);
  });
}

function isSameFile(a: MarkdownFile, b: MarkdownFile | null): boolean {
  if (!b) return false;
  return (
    a.name === b.name &&
    a.type === b.type &&
    a.size === b.size &&
    a.lastModified === b.lastModified
  );
}

export const FileUpload: React.FC<FileUploadProps> = ({
  onFileSelect,
  currentFile,
  onBatchExport,
  onNotify,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string>('');
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [isBatchExporting, setIsBatchExporting] = useState(false);
  const [batchProgress, setBatchProgress] = useState(0);
  const queueIdRef = useRef(0);

  const processFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const accepted: MarkdownFile[] = [];
      const errors: string[] = [];

      for (const file of files) {
        const validationError = getValidationError(file);
        if (validationError) {
          errors.push(`${file.name}: ${validationError}`);
          continue;
        }

        try {
          accepted.push(await readFileAsMarkdownFile(file));
        } catch {
          errors.push(`${file.name}: Error reading file`);
        }
      }

      setError(errors.join(' • '));

      if (accepted.length > 0) {
        const additions: QueueEntry[] = accepted.map((file) => ({
          id: `queue-${Date.now()}-${++queueIdRef.current}`,
          file,
          status: 'queued',
          progress: 0,
        }));
        setQueue((prev) => [...prev, ...additions]);
        setBatchProgress(0);
        onFileSelect(accepted[0]);
      }
    },
    [onFileSelect]
  );

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDragIn = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragOut = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      void processFiles(e.dataTransfer.files);
    },
    [processFiles]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        void processFiles(e.target.files);
      }
      // Clear the input value to allow re-uploading the same file
      e.target.value = '';
    },
    [processFiles]
  );

  const moveEntry = useCallback((index: number, direction: -1 | 1) => {
    setQueue((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }, []);

  const removeEntry = useCallback(
    (id: string) => {
      const index = queue.findIndex((entry) => entry.id === id);
      if (index === -1) return;

      const entry = queue[index];
      const next = queue.filter((item) => item.id !== id);
      setQueue(next);

      if (isSameFile(entry.file, currentFile)) {
        const fallback = next[Math.min(index, next.length - 1)];
        if (fallback) {
          onFileSelect(fallback.file);
        } else {
          onFileSelect({} as MarkdownFile);
        }
      }
    },
    [currentFile, onFileSelect, queue]
  );

  const clearQueue = useCallback(() => {
    setQueue([]);
    setBatchProgress(0);
    setError('');
  }, []);

  const handleBatchExport = useCallback(async () => {
    if (!onBatchExport || queue.length === 0 || isBatchExporting) return;

    const entries: BatchQueueEntry[] = queue.map(({ id, file }) => ({ id, file }));
    setError('');
    setIsBatchExporting(true);
    setBatchProgress(0);
    setQueue((prev) =>
      prev.map((entry) => ({ ...entry, status: 'queued', progress: 0, error: undefined }))
    );

    try {
      const outcome = await onBatchExport(entries, {
        onItemUpdate: (id, update) => {
          setQueue((prev) =>
            prev.map((entry) =>
              entry.id === id
                ? {
                    ...entry,
                    ...update,
                    progress: update.progress ?? entry.progress,
                  }
                : entry
            )
          );
        },
        onProgress: (completed, total, currentPercent) => {
          if (total <= 0) {
            setBatchProgress(0);
            return;
          }
          const overall = ((completed + currentPercent / 100) / total) * 100;
          setBatchProgress(Math.max(0, Math.min(100, Math.round(overall))));
        },
      });

      if (outcome.failed > 0 && outcome.succeeded === 0) {
        setError('Batch export failed for every queued document.');
      }
    } catch (batchError) {
      console.error('Batch export failed:', batchError);
      const message =
        batchError instanceof Error ? batchError.message : 'Unexpected batch export error';
      setError(message);
      onNotify?.({
        variant: 'error',
        title: 'Batch export failed',
        description: message,
      });
    } finally {
      setIsBatchExporting(false);
      setBatchProgress(100);
    }
  }, [isBatchExporting, onBatchExport, onNotify, queue]);

  const completedCount = queue.filter((entry) => entry.status === 'done').length;
  const failedCount = queue.filter((entry) => entry.status === 'error').length;

  return (
    <div className="space-y-4">
      <div
        className={`
          relative border-2 border-dashed rounded-xl p-8 text-center transition-all duration-300 ease-in-out
          ${isDragging
            ? 'border-blue-400 bg-blue-50 dark:bg-blue-900/20 scale-[1.02]'
            : 'border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500'
          }
          ${currentFile ? 'bg-green-50 dark:bg-green-900/20 border-green-400' : 'bg-gray-50 dark:bg-gray-800/50'}
        `}
        onDrag={handleDrag}
        onDragStart={handleDrag}
        onDragEnd={handleDragOut}
        onDragOver={handleDragIn}
        onDragEnter={handleDragIn}
        onDragLeave={handleDragOut}
        onDrop={handleDrop}
      >
        <input
          title="File Upload"
          type="file"
          id="file-upload"
          multiple
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          accept=".md,.markdown,.html,.htm"
          onChange={handleFileSelect}
          key={currentFile ? currentFile.name + currentFile.lastModified : 'empty'}
        />

        <div className="space-y-4">
          {currentFile ? (
            <div className="flex items-center justify-center space-x-3">
              <i className="bi bi-file-earmark-text text-3xl text-green-500" />
              <div className="text-left">
                <p className="font-semibold text-gray-900 dark:text-gray-100">{currentFile.name}</p>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {(currentFile.size / 1024).toFixed(1)} KB • {currentFile.type}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Drop more files to add them to the batch queue
                </p>
              </div>
            </div>
          ) : (
            <>
              <i className={`bi bi-cloud-upload text-4xl transition-colors duration-200 ${
                isDragging ? 'text-blue-500' : 'text-gray-400 dark:text-gray-500'
              }`} />
              <div>
                <p className="text-lg font-semibold text-gray-700 dark:text-gray-300">
                  Drop your files here
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  or click to browse — select one or many documents
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 text-xs text-gray-400">
                <span className="px-2 py-1 bg-gray-200 dark:bg-gray-700 rounded">.md</span>
                <span className="px-2 py-1 bg-gray-200 dark:bg-gray-700 rounded">.markdown</span>
                <span className="px-2 py-1 bg-gray-200 dark:bg-gray-700 rounded">.html</span>
              </div>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center space-x-2 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 p-3 rounded-lg border border-red-200 dark:border-red-800">
          <i className="bi bi-exclamation-triangle" />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {queue.length > 0 && (
        <div
          data-testid="batch-queue"
          className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
            <div className="flex items-center gap-2 min-w-0">
              <i className="bi bi-collection text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                Batch Queue
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {queue.length} {queue.length === 1 ? 'file' : 'files'}
              </span>
              {(completedCount > 0 || failedCount > 0) && (
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  • {completedCount} done
                  {failedCount > 0 ? ` • ${failedCount} failed` : ''}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={clearQueue}
              disabled={isBatchExporting}
              className="text-xs text-gray-600 dark:text-gray-300 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Clear queue
            </button>
          </div>

          <ul className="divide-y divide-gray-200 dark:divide-gray-700 max-h-64 overflow-y-auto">
            {queue.map((entry, index) => (
              <li key={entry.id} className="flex items-center gap-2 px-3 py-2 bg-white/60 dark:bg-gray-900/40">
                <span className="shrink-0 w-5 text-center" aria-hidden="true">
                  {entry.status === 'processing' ? (
                    <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-500 border-t-transparent align-middle" />
                  ) : entry.status === 'done' ? (
                    <i className="bi bi-check-circle-fill text-green-500" />
                  ) : entry.status === 'error' ? (
                    <i className="bi bi-exclamation-circle-fill text-red-500" />
                  ) : (
                    <i className="bi bi-file-earmark-text text-gray-400" />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-gray-800 dark:text-gray-200" title={entry.file.name}>
                    {entry.file.name}
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {(entry.file.size / 1024).toFixed(1)} KB • {entry.file.type}
                    {entry.status === 'processing' ? ` • ${entry.progress}%` : ''}
                  </p>
                  {entry.status === 'error' && entry.error && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5" role="status">
                      {entry.error}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onFileSelect(entry.file)}
                    disabled={isBatchExporting}
                    aria-label={`Preview ${entry.file.name}`}
                    title="Preview this document"
                    className="p-1.5 rounded text-gray-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <i className="bi bi-eye text-xs" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveEntry(index, -1)}
                    disabled={index === 0 || isBatchExporting}
                    aria-label={`Move ${entry.file.name} up`}
                    title="Move up"
                    className="p-1.5 rounded text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <i className="bi bi-chevron-up text-xs" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveEntry(index, 1)}
                    disabled={index === queue.length - 1 || isBatchExporting}
                    aria-label={`Move ${entry.file.name} down`}
                    title="Move down"
                    className="p-1.5 rounded text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <i className="bi bi-chevron-down text-xs" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeEntry(entry.id)}
                    disabled={isBatchExporting}
                    aria-label={`Remove ${entry.file.name}`}
                    title="Remove from queue"
                    className="p-1.5 rounded text-gray-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <i className="bi bi-x-lg text-xs" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="px-3 py-2.5 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 space-y-2">
            {(isBatchExporting || batchProgress > 0) && (
              <div
                className="h-1.5 w-full rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden"
                role="progressbar"
                aria-label="Batch export progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={batchProgress}
              >
                <div
                  className="h-full bg-blue-600 transition-all duration-200"
                  style={{ width: `${batchProgress}%` }}
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-500 dark:text-gray-400">
                {isBatchExporting
                  ? `Exporting ${completedCount + failedCount + 1} of ${queue.length}…`
                  : 'Successful PDFs are packaged into one .zip'}
              </span>
              <button
                type="button"
                onClick={() => void handleBatchExport()}
                disabled={!onBatchExport || isBatchExporting || queue.length === 0}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  onBatchExport && !isBatchExporting && queue.length > 0
                    ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer'
                    : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                }`}
                title="Export every queued document as PDF and download a zip archive"
              >
                {isBatchExporting ? (
                  <>
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Exporting…</span>
                  </>
                ) : (
                  <>
                    <i className="bi bi-file-earmark-zip" aria-hidden="true" />
                    <span>Batch Export PDFs</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {currentFile && (
        <div className="flex items-center justify-between p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
          <div className="flex items-center space-x-3">
            <i className="bi bi-check-circle text-green-500" />
            <span className="text-sm text-green-700 dark:text-green-300">
              File loaded successfully
            </span>
          </div>
          <button
            onClick={() => onFileSelect({} as MarkdownFile)}
            className="text-green-600 hover:text-green-700 text-sm underline cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
};
