import { CALLOUT_STYLES, type CalloutType } from '../constants/callouts';
import type { PdfSettings } from '../types';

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

/**
 * Builds the stylesheet that gives rendered Markdown its typography. It is
 * shared between the live preview and the image-PDF exporter so both render the
 * exact same heading hierarchy, lists, callouts, code panels, and tables.
 */
export const buildPreviewContentStyles = (settings: PdfSettings): string => `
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
        break-after: avoid;
        page-break-after: avoid;
        break-inside: avoid;
        page-break-inside: avoid;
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
        orphans: 2;
        widows: 2;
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
        orphans: 2;
        widows: 2;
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
        break-inside: avoid;
        page-break-inside: avoid;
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
        font-family: "Inter", system-ui, sans-serif;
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
        break-inside: avoid;
        page-break-inside: avoid;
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
        break-inside: auto;
        page-break-inside: auto;
      }
      .dark .preview-content table {
        border-color: #444;
      }
      .preview-content thead {
        display: table-header-group;
      }
      .preview-content tr {
        break-inside: avoid;
        page-break-inside: avoid;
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
      /* GFM alignment markers override the default left alignment. */
      .preview-content th[align="left"],
      .preview-content td[align="left"] {
        text-align: left;
      }
      .preview-content th[align="center"],
      .preview-content td[align="center"] {
        text-align: center;
      }
      .preview-content th[align="right"],
      .preview-content td[align="right"] {
        text-align: right;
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
        break-inside: avoid;
        page-break-inside: avoid;
      }
    `;

/**
 * Export-only rules: html2canvas rasterizes scrollbars and clips content that
 * overflows the printable width. Long code therefore wraps inside the panel and
 * all scroll containers are hidden while the PDF is captured.
 */
const IMAGE_EXPORT_OVERFLOW_STYLES = `
      .preview-content pre,
      .preview-content pre code,
      .preview-content pre code.hljs {
        white-space: pre-wrap !important;
        overflow-wrap: anywhere !important;
        word-break: break-word !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
      }
      .preview-content pre {
        width: 100% !important;
        overflow: hidden !important;
        overflow-x: hidden !important;
        overflow-y: hidden !important;
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .preview-content pre::-webkit-scrollbar,
      .preview-content pre *::-webkit-scrollbar {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
      }
      .preview-content .docsculptor-mermaid {
        overflow: hidden !important;
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .preview-content .docsculptor-mermaid::-webkit-scrollbar,
      .preview-content .docsculptor-mermaid *::-webkit-scrollbar {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
      }
`;

/**
 * Image PDFs are always rasterized on a white page, so the export stylesheet
 * disables the preview's dark-mode overrides even when the app is in dark mode
 * (html2pdf mounts the export element inside the live `.dark` document).
 */
export const buildImageExportStyles = (settings: PdfSettings): string =>
  buildPreviewContentStyles(settings).replaceAll(
    '.dark .preview-content',
    '.docsculptor-image-export--light .preview-content'
  ) + IMAGE_EXPORT_OVERFLOW_STYLES;
