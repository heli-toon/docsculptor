import React, { useEffect, useMemo, useRef, useState } from 'react';
import githubDarkThemeCss from 'highlight.js/styles/github-dark.min.css?raw';
import { MM_TO_PX, getPageDimensionsMm } from '../constants/pageDimensions';
import type { PdfSettings } from '../types';
import type { ShowToastOptions } from '../hooks/useToast';
import { useIsDarkMode } from '../hooks/useIsDarkMode';
import { hasMermaidBlocks, renderMermaidInHtml } from '../utils/mermaid';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { buildPreviewContentStyles } from '../styles/previewContentStyles';

interface PreviewProps {
  content: string;
  isProcessing: boolean;
  onClear?: () => void;
  onNotify?: (options: ShowToastOptions) => void;
  settings: PdfSettings;
}

export const Preview: React.FC<PreviewProps> = ({
  content,
  isProcessing,
  onClear,
  onNotify,
  settings,
}) => {
  const [copied, setCopied] = useState(false);
  const [pageView, setPageView] = useState(false);
  const [containerWidth, setContainerWidth] = useState(0);
  const [sheetHeight, setSheetHeight] = useState(0);
  const [renderedMermaid, setRenderedMermaid] = useState<{
    source: string;
    dark: boolean;
    html: string;
  } | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const isDark = useIsDarkMode();

  const pageDimensionsMm = useMemo(
    () => getPageDimensionsMm(settings.pageFormat, settings.orientation),
    [settings.pageFormat, settings.orientation]
  );
  const pageWidthPx = Math.round(pageDimensionsMm.width * MM_TO_PX);
  const pageMinHeightPx = Math.round(pageDimensionsMm.height * MM_TO_PX);

  useEffect(() => {
    if (!pageView) return;

    const updateMeasurements = () => {
      if (viewportRef.current) {
        setContainerWidth(viewportRef.current.clientWidth);
      }
      if (sheetRef.current) {
        setSheetHeight(sheetRef.current.scrollHeight);
      }
    };

    updateMeasurements();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateMeasurements);
      return () => window.removeEventListener('resize', updateMeasurements);
    }

    const observer = new ResizeObserver(updateMeasurements);
    if (viewportRef.current) observer.observe(viewportRef.current);
    if (sheetRef.current) observer.observe(sheetRef.current);

    return () => observer.disconnect();
  }, [pageView, content, settings]);

  const pageScale = useMemo(() => {
    if (!pageView || containerWidth <= 0) return 1;
    const availableWidth = Math.max(200, containerWidth - 48);
    return Math.min(1, availableWidth / pageWidthPx);
  }, [pageView, containerWidth, pageWidthPx]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const dynamicStyles = useMemo(() => buildPreviewContentStyles(settings), [settings]);

  const sanitizedHtml = useMemo(() => (content ? sanitizeHtml(content) : ''), [content]);

  useEffect(() => {
    if (!sanitizedHtml || !hasMermaidBlocks(sanitizedHtml)) {
      setRenderedMermaid(null);
      return;
    }

    let cancelled = false;

    renderMermaidInHtml(sanitizedHtml, {
      dark: isDark,
      fontFamily: settings.fonts.body,
    })
      .then((html) => {
        if (!cancelled) {
          setRenderedMermaid({ source: sanitizedHtml, dark: isDark, html });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRenderedMermaid(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sanitizedHtml, isDark, settings.fonts.body]);

  const displayHtml =
    renderedMermaid &&
    renderedMermaid.source === sanitizedHtml &&
    renderedMermaid.dark === isDark
      ? renderedMermaid.html
      : sanitizedHtml;

  const handleCopyHtml = async () => {
    if (!sanitizedHtml) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API is unavailable in this browser context.');
      }
      await navigator.clipboard.writeText(sanitizedHtml);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
      onNotify?.({
        variant: 'success',
        title: 'HTML copied to clipboard',
      });
    } catch {
      onNotify?.({
        variant: 'error',
        title: 'Could not copy HTML',
        description: 'Clipboard permission was denied or is unavailable in this context.',
      });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (isProcessing && !content) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex items-center space-x-3">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-500"></div>
          <span className="text-gray-600 dark:text-gray-400">Processing content...</span>
        </div>
      </div>
    );
  }

  if (!content) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-gray-500 dark:text-gray-400">
        <i className="bi bi-eye text-4xl mb-3 opacity-50" />
        <p className="text-lg font-medium">Preview will appear here</p>
        <p className="text-sm">Upload or paste a document to see the rendered preview</p>
      </div>
    );
  }

  const previewContentClassName = `preview-content max-w-none ${
    pageView ? 'p-0' : 'p-8 lg:p-12'
  }`;

  const scaledHeightPx = Math.round(Math.max(pageMinHeightPx, sheetHeight) * pageScale);
  const scaledWidthPx = Math.round(pageWidthPx * pageScale);

  return (
    <div ref={viewportRef} className="h-full overflow-auto relative scroll-smooth print-expand">
      <style>{dynamicStyles}</style>
      {isDark && (
        <style data-testid="highlight-theme-dark" data-highlight-theme="dark">
          {githubDarkThemeCss}
        </style>
      )}

      {/* Preview quick actions bar */}
      <div
        data-print-hide
        className="sticky top-0 z-10 flex items-center justify-end gap-2 px-4 py-2.5 bg-white/95 dark:bg-gray-800/95 backdrop-blur-sm border-b border-gray-200 dark:border-gray-700"
      >
        {isProcessing && (
          <span className="mr-auto inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400">
            <span className="animate-spin rounded-full h-3 w-3 border-2 border-blue-500 border-t-transparent" />
            <span>Updating…</span>
          </span>
        )}

        <button
          type="button"
          onClick={() => setPageView((prev) => !prev)}
          aria-pressed={pageView}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            pageView
              ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
              : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
          title="Toggle scaled page layout view"
        >
          <i className="bi bi-file-earmark-text" aria-hidden="true" />
          <span>Page View</span>
        </button>

        <button
          type="button"
          onClick={handleCopyHtml}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          title="Copy sanitized HTML"
        >
          <i
            className={`bi ${copied ? 'bi-check2 text-green-600 dark:text-green-400' : 'bi-clipboard'}`}
            aria-hidden="true"
          />
          <span>{copied ? 'Copied' : 'Copy HTML'}</span>
        </button>

        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          title="Print or save via browser print dialog"
        >
          <i className="bi bi-printer" aria-hidden="true" />
          <span>Print</span>
        </button>

        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            title="Clear Preview"
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {pageView ? (
        <div className="min-h-full bg-gray-100 dark:bg-gray-900/70 p-4 sm:p-6 flex flex-col items-center gap-3 print-expand print-surface">
          <div
            data-print-hide
            data-testid="page-view-badge"
            className="text-[11px] font-medium text-gray-600 dark:text-gray-300 bg-white/90 dark:bg-gray-800/90 border border-gray-200 dark:border-gray-700 rounded-full px-3 py-1 shadow-xs"
          >
            {settings.pageFormat} · {settings.orientation === 'portrait' ? 'Portrait' : 'Landscape'} (
            {pageDimensionsMm.width} × {pageDimensionsMm.height} mm) · Margins {settings.margins.top}/
            {settings.margins.right}/{settings.margins.bottom}/{settings.margins.left} mm
            {pageScale < 1 ? ` · ${Math.round(pageScale * 100)}%` : ''}
          </div>

          <div
            className="relative print-surface"
            style={{
              width: `${scaledWidthPx}px`,
              minHeight: `${scaledHeightPx}px`,
            }}
          >
            <div
              ref={sheetRef}
              data-testid="preview-page-frame"
              className="print-page-sheet bg-white dark:bg-gray-800 shadow-lg ring-1 ring-gray-200 dark:ring-gray-700 rounded-xs box-border"
              style={{
                width: `${pageWidthPx}px`,
                minHeight: `${pageMinHeightPx}px`,
                padding: `${settings.margins.top}mm ${settings.margins.right}mm ${settings.margins.bottom}mm ${settings.margins.left}mm`,
                transform: pageScale < 1 ? `scale(${pageScale})` : undefined,
                transformOrigin: 'top left',
              }}
            >
              <div
                className={previewContentClassName}
                dangerouslySetInnerHTML={{ __html: displayHtml }}
              />
            </div>
          </div>
        </div>
      ) : (
        <div
          className={previewContentClassName}
          dangerouslySetInnerHTML={{ __html: displayHtml }}
        />
      )}
    </div>
  );
};