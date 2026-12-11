import { useState, useEffect, useCallback, useRef } from 'react';
import { useHotkey } from '@tanstack/react-hotkeys';
import { FileUpload, type BatchExportHandlers, type BatchExportOutcome } from './components/FileUpload';
import { Preview } from './components/Preview';
import { Settings } from './components/Settings';
import { Toolbar } from './components/Toolbar';
import { PasteInput, type AutoSaveStatus } from './components/PasteInput';
import { ToastContainer } from './components/Toast';
import { useTheme } from './hooks/useTheme';
import { useMarkdown } from './hooks/useMarkdown';
import { usePdfExport } from './hooks/usePdfExport';
import { useToast } from './hooks/useToast';
import { inferFileName, sanitizeFileBaseName } from './utils/inferFileName';
import { runBatchPdfExport } from './utils/batchExport';
import { downloadBlob, downloadText } from './utils/download';
import { generateDocxBlob } from './utils/htmlToDocx';
import { resolveDocumentTitle } from './utils/pdfTokens';
import { buildStandaloneHtml } from './utils/standaloneHtml';
import {
  clearDraft,
  clearRecentDocuments,
  getContentByteSize,
  loadDraft,
  loadLivePreviewPreference,
  loadRecentDocuments,
  removeRecentDocument,
  saveDraft,
  saveLivePreviewPreference,
  saveRecentDocument,
} from './utils/documentStorage';
import {
  clearSavedPdfSettings,
  loadPdfSettings,
  mergePdfSettings,
  savePdfSettings,
} from './utils/settingsStorage';
import type {
  BatchQueueEntry,
  ExportFormat,
  MarkdownFile,
  PdfSettings,
  RecentDocument,
} from './types';

const AUTO_SAVE_DEBOUNCE_MS = 800;

type FileNameSource = 'inferred' | 'file' | 'custom';

interface PreviewSource {
  content: string;
  type: 'markdown' | 'html';
}

function getInitialStudioState(): {
  draft: MarkdownFile | null;
  recentDocuments: RecentDocument[];
  activeRecentId: string | null;
} {
  const draft = loadDraft();
  const recentDocuments = loadRecentDocuments();
  let activeRecentId: string | null = null;

  if (draft) {
    const match = recentDocuments.find(
      (doc) => doc.type === draft.type && doc.name.toLowerCase() === draft.name.toLowerCase()
    );
    activeRecentId = match?.id ?? null;
  }

  return { draft, recentDocuments, activeRecentId };
}

function App() {
  useTheme();
  const { processedHtml, isProcessing, processMarkdown, clearProcessedHtml } = useMarkdown();
  const { exportToPdf, exportToPdfBlob, isExporting, exportProgress } = usePdfExport();
  const { toasts, showToast, dismissToast } = useToast();

  const [initialState] = useState(getInitialStudioState);

  const [currentFile, setCurrentFile] = useState<MarkdownFile | null>(initialState.draft);
  const [editorType, setEditorType] = useState<'markdown' | 'html'>(
    () => initialState.draft?.type ?? 'markdown'
  );
  const [previewSource, setPreviewSource] = useState<PreviewSource | null>(() =>
    initialState.draft && initialState.draft.content.trim()
      ? { content: initialState.draft.content, type: initialState.draft.type }
      : null
  );
  const [livePreview, setLivePreview] = useState<boolean>(() => loadLivePreviewPreference());
  const [recentDocuments, setRecentDocuments] = useState<RecentDocument[]>(
    initialState.recentDocuments
  );
  const [activeRecentId, setActiveRecentId] = useState<string | null>(initialState.activeRecentId);
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>(() =>
    initialState.draft ? 'saved' : 'idle'
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<PdfSettings>(() => loadPdfSettings());

  const nameSourceRef = useRef<FileNameSource>(initialState.draft ? 'file' : 'inferred');
  const activeRecentIdRef = useRef<string | null>(initialState.activeRecentId);
  const autoSaveTimerRef = useRef<number | null>(null);

  const cancelPendingAutoSave = useCallback(() => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelPendingAutoSave();
    };
  }, [cancelPendingAutoSave]);

  useEffect(() => {
    savePdfSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveLivePreviewPreference(livePreview);
  }, [livePreview]);

  useEffect(() => {
    if (previewSource && previewSource.content.trim()) {
      processMarkdown(previewSource.content, previewSource.type, settings);
    } else {
      clearProcessedHtml();
    }
  }, [previewSource, processMarkdown, settings, clearProcessedHtml]);

  const persistDocumentNow = useCallback(
    (file: MarkdownFile): boolean => {
      cancelPendingAutoSave();
      const saved = saveDraft(file);

      if (!saved) {
        setAutoSaveStatus('error');
        return false;
      }

      if (file.content.trim()) {
        const { documents, savedId } = saveRecentDocument(file, {
          id: activeRecentIdRef.current ?? undefined,
        });
        setRecentDocuments(documents);
        if (savedId) {
          activeRecentIdRef.current = savedId;
          setActiveRecentId(savedId);
        }
      }

      setAutoSaveStatus('saved');
      return true;
    },
    [cancelPendingAutoSave]
  );

  const scheduleAutoSave = useCallback(
    (file: MarkdownFile) => {
      cancelPendingAutoSave();
      setAutoSaveStatus('saving');
      autoSaveTimerRef.current = window.setTimeout(() => {
        autoSaveTimerRef.current = null;
        persistDocumentNow(file);
      }, AUTO_SAVE_DEBOUNCE_MS);
    },
    [cancelPendingAutoSave, persistDocumentNow]
  );

  const resetActiveDocument = useCallback(() => {
    cancelPendingAutoSave();
    nameSourceRef.current = 'inferred';
    activeRecentIdRef.current = null;
    setActiveRecentId(null);
    setCurrentFile(null);
    setPreviewSource(null);
    clearProcessedHtml();
    clearDraft();
    setAutoSaveStatus('idle');
  }, [cancelPendingAutoSave, clearProcessedHtml]);

  const handleClearPreview = useCallback(() => {
    resetActiveDocument();
    setEditorType('markdown');
  }, [resetActiveDocument]);

  const handleFileSelect = useCallback(
    (file: MarkdownFile) => {
      if (!file.name) {
        handleClearPreview();
        return;
      }
      nameSourceRef.current = 'file';
      activeRecentIdRef.current = null;
      setActiveRecentId(null);
      setEditorType(file.type);
      setCurrentFile(file);
      setPreviewSource(file.content.trim() ? { content: file.content, type: file.type } : null);
      persistDocumentNow(file);
    },
    [handleClearPreview, persistDocumentNow]
  );

  const handleEditorChange = useCallback(
    (nextContent: string, nextType: 'markdown' | 'html') => {
      setEditorType(nextType);
      if (!nextContent && nameSourceRef.current === 'inferred') {
        resetActiveDocument();
        return;
      }

      const nextName =
        nameSourceRef.current === 'inferred' || !currentFile
          ? inferFileName(nextContent, nextType)
          : currentFile.name;

      const updatedFile: MarkdownFile = {
        name: nextName,
        content: nextContent,
        type: nextType,
        size: getContentByteSize(nextContent),
        lastModified: Date.now(),
      };

      setCurrentFile(updatedFile);
      if (!nextContent.trim()) {
        setPreviewSource(null);
      }
      scheduleAutoSave(updatedFile);
    },
    [currentFile, resetActiveDocument, scheduleAutoSave]
  );

  const handlePastePreview = useCallback(
    (content: string, type: 'markdown' | 'html') => {
      if (!content.trim()) {
        setPreviewSource(null);
        return;
      }

      setCurrentFile((prev) => {
        const shouldInfer = nameSourceRef.current === 'inferred' || !prev;
        const name = shouldInfer ? inferFileName(content, type) : prev.name;
        if (prev && prev.content === content && prev.type === type && prev.name === name) {
          return prev;
        }
        return {
          name,
          content,
          type,
          size: getContentByteSize(content),
          lastModified: Date.now(),
        };
      });
      setPreviewSource({ content, type });
    },
    []
  );

  const handleRenameFile = useCallback(
    (newBaseName: string) => {
      setCurrentFile((prev) => {
        if (!prev) return prev;
        const extMatch = prev.name.match(/\.(md|markdown|html|htm)$/i);
        const ext = extMatch ? extMatch[0] : `.${prev.type === 'markdown' ? 'md' : 'html'}`;
        const currentBase = extMatch ? prev.name.slice(0, -extMatch[0].length) : prev.name;
        const sanitizedBase = sanitizeFileBaseName(newBaseName, currentBase || 'document');
        const updated = {
          ...prev,
          name: `${sanitizedBase}${ext}`,
        };
        nameSourceRef.current = 'custom';
        scheduleAutoSave(updated);
        return updated;
      });
    },
    [scheduleAutoSave]
  );

  const handleRestoreRecent = useCallback(
    (doc: RecentDocument) => {
      nameSourceRef.current = 'file';
      activeRecentIdRef.current = doc.id;
      setActiveRecentId(doc.id);

      const restoredFile: MarkdownFile = {
        name: doc.name,
        content: doc.content,
        type: doc.type,
        size: doc.size,
        lastModified: doc.lastModified,
      };

      setEditorType(doc.type);
      setCurrentFile(restoredFile);
      setPreviewSource({ content: doc.content, type: doc.type });
      persistDocumentNow(restoredFile);
      showToast({
        variant: 'info',
        title: 'Document restored',
        description: `Loaded ${doc.name}`,
      });
    },
    [persistDocumentNow, showToast]
  );

  const handleRemoveRecent = useCallback((id: string) => {
    const next = removeRecentDocument(id);
    setRecentDocuments(next);
    if (activeRecentIdRef.current === id) {
      activeRecentIdRef.current = null;
      setActiveRecentId(null);
    }
  }, []);

  const handleClearRecent = useCallback(() => {
    clearRecentDocuments();
    setRecentDocuments([]);
    activeRecentIdRef.current = null;
    setActiveRecentId(null);
    showToast({
      variant: 'info',
      title: 'Recent history cleared',
    });
  }, [showToast]);

  const getExportBaseName = useCallback(() => {
    const strippedName = currentFile
      ? currentFile.name.replace(/\.(md|markdown|html|htm)$/i, '')
      : 'document';
    return sanitizeFileBaseName(strippedName, 'document');
  }, [currentFile]);

  const handleExport = useCallback(async () => {
    if (!processedHtml) return;
    try {
      const fileName = getExportBaseName();
      await exportToPdf(processedHtml, fileName, settings);
      showToast({
        variant: 'success',
        title: 'PDF exported',
        description: `Downloaded ${fileName}.pdf`,
      });
    } catch (error) {
      console.error('Export failed:', error);
      showToast({
        variant: 'error',
        title: 'PDF export failed',
        description: 'Check your document content or try switching export mode.',
      });
    }
  }, [processedHtml, getExportBaseName, exportToPdf, settings, showToast]);

  const handleExportHtml = useCallback(async () => {
    if (!processedHtml) return;
    const fileName = getExportBaseName();

    try {
      const html = await buildStandaloneHtml({
        title: resolveDocumentTitle(processedHtml, fileName, settings.coverTitle),
        htmlContent: processedHtml,
        settings,
      });
      downloadText(html, `${fileName}.html`, 'text/html;charset=utf-8');
      showToast({
        variant: 'success',
        title: 'Standalone HTML exported',
        description: `Downloaded ${fileName}.html with embedded styles and fonts.`,
      });
    } catch (error) {
      console.error('HTML export failed:', error);
      showToast({
        variant: 'error',
        title: 'HTML export failed',
        description: 'Could not assemble the standalone HTML document.',
      });
    }
  }, [processedHtml, getExportBaseName, settings, showToast]);

  const handleExportDocx = useCallback(async () => {
    if (!processedHtml) return;
    const fileName = getExportBaseName();

    try {
      const blob = await generateDocxBlob(processedHtml, fileName, settings);
      downloadBlob(blob, `${fileName}.docx`);
      showToast({
        variant: 'success',
        title: 'Word document exported',
        description: `Downloaded ${fileName}.docx`,
      });
    } catch (error) {
      console.error('DOCX export failed:', error);
      showToast({
        variant: 'error',
        title: 'Word export failed',
        description: 'Could not convert this document to .docx.',
      });
    }
  }, [processedHtml, getExportBaseName, settings, showToast]);

  const handleExportSource = useCallback(() => {
    if (!currentFile?.content.trim()) {
      showToast({
        variant: 'info',
        title: 'No source document',
        description: 'Upload or write a document before downloading its source.',
      });
      return;
    }

    const extension = currentFile.type === 'markdown' ? 'md' : 'html';
    const fileName = getExportBaseName();
    downloadText(
      currentFile.content,
      `${fileName}.${extension}`,
      currentFile.type === 'markdown'
        ? 'text/markdown;charset=utf-8'
        : 'text/html;charset=utf-8'
    );
    showToast({
      variant: 'success',
      title: 'Source exported',
      description: `Downloaded ${fileName}.${extension}`,
    });
  }, [currentFile, getExportBaseName, showToast]);

  const handleExportFormat = useCallback(
    (format: ExportFormat) => {
      if (format === 'pdf') {
        void handleExport();
      } else if (format === 'html') {
        void handleExportHtml();
      } else if (format === 'markdown') {
        handleExportSource();
      } else if (format === 'docx') {
        void handleExportDocx();
      }
    },
    [handleExport, handleExportDocx, handleExportHtml, handleExportSource]
  );

  const handleBatchExport = useCallback(
    async (
      entries: BatchQueueEntry[],
      handlers: BatchExportHandlers
    ): Promise<BatchExportOutcome> => {
      const result = await runBatchPdfExport(
        entries.map((entry) => entry.file),
        settings,
        exportToPdfBlob,
        {
          onItemUpdate: (index, update) => {
            const entry = entries[index];
            if (entry) handlers.onItemUpdate(entry.id, update);
          },
          onProgress: handlers.onProgress,
        }
      );

      if (result.zipBlob) {
        downloadBlob(result.zipBlob, result.zipFileName);
      }

      if (result.failed.length > 0) {
        showToast({
          variant: result.succeeded.length > 0 ? 'info' : 'error',
          title: `${result.succeeded.length} of ${entries.length} PDFs exported`,
          description: result.failed.map((failure) => failure.fileName).join(', '),
        });
      } else {
        showToast({
          variant: 'success',
          title: 'Batch export complete',
          description: `Downloaded ${result.zipFileName} with ${result.succeeded.length} PDFs.`,
        });
      }

      return {
        succeeded: result.succeeded.length,
        failed: result.failed.length,
      };
    },
    [exportToPdfBlob, settings, showToast]
  );

  const handleSettingsToggle = useCallback(() => {
    setSettingsOpen((prev) => !prev);
  }, []);

  const handleResetSettings = useCallback(() => {
    clearSavedPdfSettings();
    setSettings(mergePdfSettings(null));
    showToast({
      variant: 'info',
      title: 'Settings reset to defaults',
    });
  }, [showToast]);

  const handleSaveDraft = useCallback(() => {
    if (currentFile && currentFile.content.trim()) {
      const ok = persistDocumentNow(currentFile);
      if (ok) {
        showToast({
          variant: 'success',
          title: 'Draft saved locally',
        });
      } else {
        showToast({
          variant: 'error',
          title: 'Could not save draft',
          description: 'Browser local storage is unavailable or full.',
        });
      }
    } else {
      showToast({
        variant: 'info',
        title: 'Nothing to save',
        description: 'Upload or paste content before saving a draft.',
      });
    }
  }, [currentFile, persistDocumentNow, showToast]);

  const handleOpenFile = useCallback(() => {
    document.getElementById('file-upload')?.click();
  }, []);

  useHotkey('Mod+E', (e) => {
    e.preventDefault();
    handleExport();
  });

  useHotkey('Mod+O', (e) => {
    e.preventDefault();
    handleOpenFile();
  });

  useHotkey('Mod+S', (e) => {
    e.preventDefault();
    handleSaveDraft();
  });

  useHotkey('Mod+,', (e) => {
    e.preventDefault();
    handleSettingsToggle();
  });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (
        settingsOpen &&
        !target.closest('[data-settings-panel]') &&
        !target.closest('[data-settings-trigger]')
      ) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [settingsOpen]);

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 flex flex-col print-expand">
      <Toolbar
        currentFile={currentFile}
        onExport={handleExport}
        onExportFormat={handleExportFormat}
        onRenameFile={handleRenameFile}
        onSettingsToggle={handleSettingsToggle}
        isExporting={isExporting}
        exportProgress={exportProgress}
        settingsOpen={settingsOpen}
        canExport={!!processedHtml}
        recentDocuments={recentDocuments}
        activeRecentId={activeRecentId}
        onRestoreRecent={handleRestoreRecent}
        onRemoveRecent={handleRemoveRecent}
        onClearRecent={handleClearRecent}
      />

      {settingsOpen && (
        <div
          data-print-hide
          className="fixed inset-0 bg-black/25 dark:bg-black/50 z-30 pointer-events-none"
        />
      )}

      <div className="flex-1 relative lg:overflow-hidden print-expand">
        <div className={`flex-1 ${settingsOpen ? 'lg:mr-80' : ''} lg:h-full print-expand`}>
          <div className="flex flex-col lg:flex-row lg:h-full print-expand">
            <div
              data-print-hide
              className="w-full lg:w-1/2 lg:h-full flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
            >
              <div className="p-6 border-b border-gray-100 dark:border-gray-800">
                <h2 className="text-lg font-semibold mb-2">Upload &amp; Edit Document</h2>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Upload a Markdown or HTML file, or write directly in the live editor
                </p>
              </div>

              <div className="flex-1 overflow-y-auto p-6 min-h-0">
                <FileUpload
                  onFileSelect={handleFileSelect}
                  currentFile={currentFile}
                  onBatchExport={handleBatchExport}
                  onNotify={showToast}
                />
                <div className="mt-6">
                  <PasteInput
                    content={currentFile?.content ?? ''}
                    type={currentFile?.type ?? editorType}
                    onChange={handleEditorChange}
                    onPreview={handlePastePreview}
                    onClear={handleClearPreview}
                    livePreview={livePreview}
                    onLivePreviewChange={setLivePreview}
                    autoSaveStatus={autoSaveStatus}
                    isProcessing={isProcessing}
                  />
                </div>
              </div>
            </div>

            <div className="w-full lg:w-1/2 lg:h-full flex flex-col min-h-0 bg-white dark:bg-gray-900 print-expand print-surface">
              <div
                data-print-hide
                className="p-6 border-b border-gray-100 dark:border-gray-800"
              >
                <h2 className="text-lg font-semibold mb-2">Preview</h2>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Live preview of your rendered document
                </p>
              </div>

              <div className="flex-1 overflow-y-auto p-6 min-h-0 print-expand print-surface">
                <div className="h-full border border-gray-200 dark:border-gray-700 rounded-lg overflow-auto bg-white dark:bg-gray-800 print-expand print-surface">
                  <Preview
                    content={processedHtml}
                    isProcessing={isProcessing}
                    onClear={processedHtml ? handleClearPreview : undefined}
                    onNotify={showToast}
                    settings={settings}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <Settings
          settings={settings}
          onSettingsChange={setSettings}
          onReset={handleResetSettings}
          onNotify={showToast}
          isOpen={settingsOpen}
          onToggle={handleSettingsToggle}
        />
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
