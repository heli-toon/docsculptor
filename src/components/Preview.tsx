import React, { useEffect, useMemo, useRef, useState } from 'react';
import githubDarkThemeCss from 'highlight.js/styles/github-dark.min.css?raw';
import { MM_TO_PX, getPageDimensionsMm } from '../constants/pageDimensions';
import { CALLOUT_STYLES, type CalloutType } from '../constants/callouts';
import type { PdfSettings } from '../types';
import type { ShowToastOptions } from '../hooks/useToast';
import { useIsDarkMode } from '../hooks/useIsDarkMode';
import { hasMermaidBlocks, renderMermaidInHtml } from '../utils/mermaid';
import { sanitizeHtml } from '../utils/sanitizeHtml';

interface PreviewProps {
  content: string;
  isProcessing: boolean;
  onClear?: () => void;
  onNotify?: (options: ShowToastOptions) => void;
  settings: PdfSettings;
}

const CALLOUT_STYLE_RULES = (
  Object.entries(CALLOUT_STYLES) as Array<[CalloutType, (typeof CALLOUT_STYLES)[CalloutType]]>
)
  .map(
    ([type, style]) => `
      .preview-content .docsculptor-callout-${type} {
        border-left-color: ${style.accent};
        background-color: ${style.background};
      }
      .dark .preview-content .docsculptor-callout-${type} {
        border-left-color: ${style.darkAccent};
        background-color: ${style.darkBackground};
      }
      .dark .preview-content .docsculptor-callout-${type} p {
        color: ${style.darkText};
      }
      .preview-content .docsculptor-callout-${type} .docsculptor-callout-title {
        color: ${style.accent};
      }
      .dark .preview-content .docsculptor-callout-${type} .docsculptor-callout-title {
        color: ${style.darkAccent};
      }
    `
  )
  .join('\n');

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

  const dynamicStyles = useMemo(() => {
    return `
      .preview-content {
        font-family: ${settings.fonts.body};
        font-size: ${settings.fontSize.body}px;
        line-height: 1.6;
        color: #1f2937;
        overflow-wrap: break-word;
      }
      .dark .preview-content {
        color: #e5e7eb;
      }
      .preview-content > :first-child {
        margin-top: 0;
      }
      .preview-content > :last-child {
        margin-bottom: 0;
      }
      .preview-content h1, 
      .preview-content h2, 
      .preview-content h3, 
      .preview-content h4, 
      .preview-content h5, 
      .preview-content h6 {
        font-family: ${settings.fonts.headings};
        font-weight: 700;
        letter-spacing: -0.025em;
        line-height: 1.25;
        color: #111827;
        margin-top: 2em;
        margin-bottom: 0.8em;
      }
      .dark .preview-content h1,
      .dark .preview-content h2,
      .dark .preview-content h3,
      .dark .preview-content h4,
      .dark .preview-content h5,
      .dark .preview-content h6 {
        color: #f9fafb;
      }
      .preview-content h1 { 
        font-size: ${settings.fontSize.headings}px; 
        border-bottom: 1px solid #ccc;
        padding-bottom: 0.2em;
      }
      .dark .preview-content h1 {
        border-bottom-color: #4b5563;
      }
      .preview-content h2 { font-size: ${settings.fontSize.headings * 0.88}px; }
      .preview-content h3 { font-size: ${settings.fontSize.headings * 0.78}px; }
      .preview-content h4 {
        font-size: ${Math.max(settings.fontSize.body * 1.2, settings.fontSize.headings * 0.68)}px;
        margin-top: 1.8em;
      }
      .preview-content h5 {
        font-size: ${Math.max(settings.fontSize.body * 1.08, settings.fontSize.headings * 0.6)}px;
        font-weight: 600;
        margin-top: 1.6em;
      }
      .preview-content h6 {
        font-size: ${Math.max(settings.fontSize.body, settings.fontSize.headings * 0.54)}px;
        font-weight: 600;
        letter-spacing: 0;
        margin-top: 1.4em;
      }

      /* Body copy */
      .preview-content p {
        margin: 0.85em 0;
      }
      .preview-content strong {
        font-weight: 700;
      }

      /* Lists */
      .preview-content ul,
      .preview-content ol {
        margin: 0.9em 0 1.3em;
        padding-left: 1.75em;
      }
      .preview-content ul {
        list-style: disc outside;
      }
      .preview-content ol {
        list-style: decimal outside;
      }
      .preview-content ul ul {
        list-style-type: circle;
      }
      .preview-content ul ul ul {
        list-style-type: square;
      }
      .preview-content li {
        margin: 0.3em 0;
        padding-left: 0.1em;
      }
      .preview-content li > p {
        margin: 0.35em 0;
      }
      .preview-content li > ul,
      .preview-content li > ol {
        margin: 0.3em 0 0.5em;
        padding-left: 1.5em;
      }

      /* GFM task lists */
      .preview-content .contains-task-list {
        padding-left: 0.35em;
        list-style: none;
      }
      .preview-content .contains-task-list .contains-task-list {
        margin: 0.25em 0 0.35em;
        padding-left: 1.5em;
      }
      .preview-content .task-list-item {
        position: relative;
        margin: 0.3em 0;
        padding-left: 1.65em;
        list-style: none;
      }
      .preview-content .task-list-item > input[type="checkbox"] {
        position: absolute;
        top: 0.35em;
        left: 0;
        width: 1em;
        height: 1em;
        margin: 0;
        accent-color: #2563eb;
      }
      .preview-content .task-list-item:has(> input[type="checkbox"]:checked) {
        color: #6b7280;
      }
      .dark .preview-content .task-list-item:has(> input[type="checkbox"]:checked) {
        color: #9ca3af;
      }

      /* Blockquotes */
      .preview-content blockquote {
        margin: 1.6em 0;
        padding: 0.85em 1.15em;
        border-left: 4px solid #3b82f6;
        border-radius: 0 0.5rem 0.5rem 0;
        background-color: #eff6ff;
        color: #374151;
        font-style: normal;
        quotes: none;
      }
      .preview-content blockquote > :first-child {
        margin-top: 0;
      }
      .preview-content blockquote > :last-child {
        margin-bottom: 0;
      }
      .preview-content blockquote p {
        margin: 0.5em 0;
      }
      .preview-content blockquote blockquote {
        margin: 0.9em 0 0;
        border-left-color: #60a5fa;
        background-color: rgba(219, 234, 254, 0.65);
      }
      .dark .preview-content blockquote {
        border-left-color: #60a5fa;
        background-color: rgba(30, 58, 138, 0.22);
        color: #e5e7eb;
      }
      .dark .preview-content blockquote blockquote {
        background-color: rgba(30, 58, 138, 0.35);
      }

      /* Links */
      .preview-content a {
        color: #2563eb;
        font-weight: 500;
        text-decoration: underline;
        text-decoration-thickness: 1px;
        text-underline-offset: 2px;
      }
      .preview-content a:hover {
        color: #1d4ed8;
        text-decoration-thickness: 2px;
      }
      .dark .preview-content a {
        color: #60a5fa;
      }
      .dark .preview-content a:hover {
        color: #93c5fd;
      }

      .preview-content hr {
        border: 0;
        border-top: 2px solid #d1d5db;
        margin: 2.5em 0;
      }
      .dark .preview-content hr {
        border-top-color: #4b5563;
      }

      .preview-content .docsculptor-page-break {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 2.25em 0;
        border-top: 2px dashed #9ca3af;
        height: 0;
        overflow: visible;
      }
      .preview-content .docsculptor-page-break::after {
        content: 'Page Break';
        position: relative;
        top: -1px;
        padding: 2px 10px;
        font-family: system-ui, sans-serif;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: #4b5563;
        background: #f3f4f6;
        border: 1px solid #d1d5db;
        border-radius: 9999px;
      }
      .dark .preview-content .docsculptor-page-break {
        border-top-color: #6b7280;
      }
      .dark .preview-content .docsculptor-page-break::after {
        color: #d1d5db;
        background: #374151;
        border-color: #4b5563;
      }

      /* GitHub-style callouts / admonitions */
      .preview-content .docsculptor-callout {
        margin: 1.75em 0;
        padding: 0.9em 1.15em;
        border-left: 4px solid #2563eb;
        border-radius: 0 0.5rem 0.5rem 0;
        background-color: #eff6ff;
        font-style: normal;
        quotes: none;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .preview-content .docsculptor-callout > :first-child {
        margin-top: 0;
      }
      .preview-content .docsculptor-callout > :last-child {
        margin-bottom: 0;
      }
      .preview-content .docsculptor-callout p {
        color: #374151;
      }
      .preview-content .docsculptor-callout .docsculptor-callout-title {
        margin: 0 0 0.45em;
        font-family: ${settings.fonts.headings};
        font-size: 0.82em;
        font-weight: 700;
        letter-spacing: 0.06em;
        line-height: 1.3;
        text-transform: uppercase;
        border: 0;
      }
      .dark .preview-content .docsculptor-callout p {
        color: #e5e7eb;
      }
      ${CALLOUT_STYLE_RULES}

      /* Mermaid diagrams */
      .preview-content .docsculptor-mermaid {
        display: flex;
        justify-content: center;
        align-items: center;
        margin: 1.75em 0;
        padding: 0.5em;
        overflow-x: auto;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .preview-content .docsculptor-mermaid svg {
        max-width: 100%;
        height: auto;
      }
      .preview-content .docsculptor-mermaid-error {
        display: block;
        padding: 0.85em 1.1em;
        border: 1px solid #fca5a5;
        border-left: 4px solid #dc2626;
        border-radius: 0 0.5rem 0.5rem 0;
        background-color: #fef2f2;
      }
      .preview-content .docsculptor-mermaid-error-label {
        margin: 0 0 0.5em;
        color: #b91c1c;
        font-family: ${settings.fonts.headings};
        font-size: 0.85em;
        font-weight: 700;
      }
      .dark .preview-content .docsculptor-mermaid-error {
        border-color: #7f1d1d;
        border-left-color: #f87171;
        background-color: #450a0a;
      }
      .dark .preview-content .docsculptor-mermaid-error-label {
        color: #fecaca;
      }

      /* GFM footnotes */
      .preview-content .footnotes {
        margin-top: 3em;
        padding-top: 1em;
        border-top: 1px solid #e5e7eb;
        font-size: 0.9em;
      }
      .dark .preview-content .footnotes {
        border-top-color: #4b5563;
      }
      .preview-content .footnotes h2 {
        margin: 0 0 0.6em;
        font-family: ${settings.fonts.headings};
        font-size: 1em;
        font-weight: 700;
        color: #4b5563;
      }
      .dark .preview-content .footnotes h2 {
        color: #9ca3af;
      }
      .preview-content .footnotes ol {
        margin: 0;
        padding-left: 1.35em;
      }
      .preview-content .footnotes li {
        margin: 0.35em 0;
      }
      .preview-content .footnotes li p {
        margin: 0;
      }
      .preview-content .footnotes a {
        color: #2563eb;
        text-decoration: none;
      }
      .dark .preview-content .footnotes a {
        color: #60a5fa;
      }
      .preview-content sup a {
        font-weight: 600;
        text-decoration: none;
      }
      
      .preview-content code,
      .preview-content pre {
        font-family: ${settings.fonts.code};
        font-size: ${settings.fontSize.code}px;
      }

      /* Inline code chips */
      .preview-content code {
        padding: 0.15em 0.35em;
        border: 1px solid #dbeafe;
        border-radius: 0.3rem;
        background-color: #eff6ff;
        color: #1e40af;
        white-space: break-spaces;
      }
      .dark .preview-content code {
        border-color: #1e3a8a;
        background-color: rgba(30, 58, 138, 0.35);
        color: #bfdbfe;
      }

      /* Fenced code panels */
      .preview-content pre {
        margin: 1.5em 0;
        padding: 1em 1.15em;
        border: 1px solid #e2e8f0;
        border-radius: 0.75rem;
        background-color: #f8fafc;
        line-height: 1.55;
        overflow-x: auto;
      }
      .dark .preview-content pre {
        border-color: #1f2937;
        background-color: #0f172a;
      }
      .preview-content pre code,
      .preview-content pre code.hljs {
        padding: 0;
        border: 0;
        border-radius: 0;
        background: transparent;
        color: inherit;
        white-space: pre;
      }

      /* Clean Table Styling - Matches PDF export better */
      .preview-content table {
        width: 100%;
        border-collapse: collapse;
        margin: 1.5em 0;
        border: 1px solid #ddd;
      }
      .dark .preview-content table {
        border-color: #444;
      }
      .preview-content th {
        background: #f5f5f5;
        padding: 8px 12px;
        font-weight: 600;
        text-align: left;
        border: 1px solid #ddd;
      }
      .dark .preview-content th {
        background: #333;
        border-color: #444;
      }
      .preview-content td {
        padding: 8px 12px;
        border: 1px solid #ddd;
      }
      .dark .preview-content td {
        border-color: #444;
      }
      
      /* KaTeX Standard Styles */
      .preview-content .katex-display {
        margin: 1.5em 0;
        padding: 1em;
        text-align: center;
      }
      .preview-content .katex .frac-line {
        border-bottom-width: 0.04em !important;
        margin: 0.1em 0 !important;
      }
      .preview-content .katex .mfrac {
        vertical-align: middle !important;
      }
      .preview-content .katex .mfrac > span {
        text-align: center !important;
      }

      /* Image Padding */
      .preview-content img {
        margin-top: 1.5em;
        margin-bottom: 1.5em;
        max-width: 100%;
        height: auto;
      }
    `;
  }, [settings]);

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