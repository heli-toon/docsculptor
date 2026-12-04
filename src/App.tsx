import { useState, useEffect, useCallback } from 'react';
import { useHotkey } from '@tanstack/react-hotkeys';
import { FileUpload } from './components/FileUpload';
import { Preview } from './components/Preview';
import { Settings } from './components/Settings';
import { Toolbar } from './components/Toolbar';
import { PasteInput } from './components/PasteInput';
import { ToastContainer } from './components/Toast';
import { useTheme } from './hooks/useTheme';
import { useMarkdown } from './hooks/useMarkdown';
import { usePdfExport } from './hooks/usePdfExport';
import { useToast } from './hooks/useToast';
import { inferFileName, sanitizeFileBaseName } from './utils/inferFileName';
import {
  clearSavedPdfSettings,
  loadPdfSettings,
  mergePdfSettings,
  savePdfSettings,
} from './utils/settingsStorage';
import type { MarkdownFile, PdfSettings } from './types';

function App() {
  useTheme();
  const { processedHtml, isProcessing, processMarkdown, clearProcessedHtml } = useMarkdown();
  const { exportToPdf, isExporting, exportProgress } = usePdfExport();
  const { toasts, showToast, dismissToast } = useToast();

  const [currentFile, setCurrentFile] = useState<MarkdownFile | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<PdfSettings>(() => loadPdfSettings());

  useEffect(() => {
    savePdfSettings(settings);
  }, [settings]);

  useEffect(() => {
    const savedDraft = localStorage.getItem('docsculptor_draft');
    if (savedDraft) {
      try {
        setCurrentFile(JSON.parse(savedDraft));
      } catch (e) {
        console.error('Failed to load draft:', e);
      }
    }
  }, []);

  useEffect(() => {
    if (currentFile && currentFile.name) {
      processMarkdown(currentFile.content, currentFile.type, settings);
    }
  }, [currentFile, processMarkdown, settings]);

  const handleFileSelect = (file: MarkdownFile) => {
    if (!file.name) {
      setCurrentFile(null);
      clearProcessedHtml();
      return;
    }
    setCurrentFile(file);
  };

  const handlePastePreview = (content: string, type: 'markdown' | 'html') => {
    setCurrentFile({
      name: inferFileName(content, type),
      content,
      type,
      size: new Blob([content]).size,
      lastModified: Date.now(),
    });
  };

  const handleRenameFile = useCallback((newBaseName: string) => {
    setCurrentFile(prev => {
      if (!prev) return prev;
      const extMatch = prev.name.match(/\.(md|markdown|html|htm)$/i);
      const ext = extMatch ? extMatch[0] : `.${prev.type === 'markdown' ? 'md' : 'html'}`;
      const currentBase = extMatch ? prev.name.slice(0, -extMatch[0].length) : prev.name;
      const sanitizedBase = sanitizeFileBaseName(newBaseName, currentBase || 'document');
      return {
        ...prev,
        name: `${sanitizedBase}${ext}`,
      };
    });
  }, []);

  const handleExport = useCallback(async () => {
    if (!processedHtml) return;
    try {
      const strippedName = currentFile
        ? currentFile.name.replace(/\.(md|markdown|html|htm)$/i, '')
        : 'document';
      const fileName = sanitizeFileBaseName(strippedName, 'document');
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
  }, [processedHtml, currentFile, exportToPdf, settings, showToast]);

  const handleSettingsToggle = useCallback(() => {
    setSettingsOpen(prev => !prev);
  }, []);

  const handleResetSettings = useCallback(() => {
    clearSavedPdfSettings();
    setSettings(mergePdfSettings(null));
    showToast({
      variant: 'info',
      title: 'Settings reset to defaults',
    });
  }, [showToast]);

  const handleClearPreview = () => {
    setCurrentFile(null);
    clearProcessedHtml();
    localStorage.removeItem('docsculptor_draft');
  };

  const handleSaveDraft = useCallback(() => {
    if (currentFile) {
      try {
        localStorage.setItem('docsculptor_draft', JSON.stringify(currentFile));
        showToast({
          variant: 'success',
          title: 'Draft saved locally',
        });
      } catch (error) {
        console.error('Failed to save draft:', error);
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
  }, [currentFile, showToast]);

  const handleOpenFile = useCallback(() => {
    document.getElementById('file-upload')?.click();
  }, []);

  useHotkey('Mod+E', e => {
    e.preventDefault();
    handleExport();
  });

  useHotkey('Mod+O', e => {
    e.preventDefault();
    handleOpenFile();
  });

  useHotkey('Mod+S', e => {
    e.preventDefault();
    handleSaveDraft();
  });

  useHotkey('Mod+,', e => {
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
        onRenameFile={handleRenameFile}
        onSettingsToggle={handleSettingsToggle}
        isExporting={isExporting}
        exportProgress={exportProgress}
        settingsOpen={settingsOpen}
        canExport={!!processedHtml}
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
                <h2 className="text-lg font-semibold mb-2">Upload Document</h2>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Upload your Markdown or HTML file to get started
                </p>
              </div>

              <div className="flex-1 overflow-y-auto p-6 min-h-0">
                <FileUpload
                  onFileSelect={handleFileSelect}
                  currentFile={currentFile}
                />
                <div className="mt-6">
                  <PasteInput
                    onPreview={handlePastePreview}
                    onClear={handleClearPreview}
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
          isOpen={settingsOpen}
          onToggle={handleSettingsToggle}
        />
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
