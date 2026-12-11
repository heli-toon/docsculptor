import githubHighlightCss from 'highlight.js/styles/github.min.css?raw';
import katexCss from 'katex/dist/katex.min.css?raw';
import KaTeXAMSRegular from 'katex/dist/fonts/KaTeX_AMS-Regular.woff2?url';
import KaTeXCaligraphicBold from 'katex/dist/fonts/KaTeX_Caligraphic-Bold.woff2?url';
import KaTeXCaligraphicRegular from 'katex/dist/fonts/KaTeX_Caligraphic-Regular.woff2?url';
import KaTeXFrakturBold from 'katex/dist/fonts/KaTeX_Fraktur-Bold.woff2?url';
import KaTeXFrakturRegular from 'katex/dist/fonts/KaTeX_Fraktur-Regular.woff2?url';
import KaTeXMainBoldItalic from 'katex/dist/fonts/KaTeX_Main-BoldItalic.woff2?url';
import KaTeXMainBold from 'katex/dist/fonts/KaTeX_Main-Bold.woff2?url';
import KaTeXMainItalic from 'katex/dist/fonts/KaTeX_Main-Italic.woff2?url';
import KaTeXMainRegular from 'katex/dist/fonts/KaTeX_Main-Regular.woff2?url';
import KaTeXMathBoldItalic from 'katex/dist/fonts/KaTeX_Math-BoldItalic.woff2?url';
import KaTeXMathItalic from 'katex/dist/fonts/KaTeX_Math-Italic.woff2?url';
import KaTeXSansSerifBold from 'katex/dist/fonts/KaTeX_SansSerif-Bold.woff2?url';
import KaTeXSansSerifItalic from 'katex/dist/fonts/KaTeX_SansSerif-Italic.woff2?url';
import KaTeXSansSerifRegular from 'katex/dist/fonts/KaTeX_SansSerif-Regular.woff2?url';
import KaTeXScriptRegular from 'katex/dist/fonts/KaTeX_Script-Regular.woff2?url';
import KaTeXSize1Regular from 'katex/dist/fonts/KaTeX_Size1-Regular.woff2?url';
import KaTeXSize2Regular from 'katex/dist/fonts/KaTeX_Size2-Regular.woff2?url';
import KaTeXSize3Regular from 'katex/dist/fonts/KaTeX_Size3-Regular.woff2?url';
import KaTeXSize4Regular from 'katex/dist/fonts/KaTeX_Size4-Regular.woff2?url';
import KaTeXTypewriterRegular from 'katex/dist/fonts/KaTeX_Typewriter-Regular.woff2?url';
import { CALLOUT_STYLES, type CalloutType } from '../constants/callouts';
import { getPageDimensionsMm } from '../constants/pageDimensions';
import type { PdfSettings } from '../types';
import { blobToDataUrl } from './download';
import { renderMermaidInHtml } from './mermaid';
import { sanitizeHtml } from './sanitizeHtml';

const KATEX_FONT_URLS: Record<string, string> = {
  'KaTeX_AMS-Regular.woff2': KaTeXAMSRegular,
  'KaTeX_Caligraphic-Bold.woff2': KaTeXCaligraphicBold,
  'KaTeX_Caligraphic-Regular.woff2': KaTeXCaligraphicRegular,
  'KaTeX_Fraktur-Bold.woff2': KaTeXFrakturBold,
  'KaTeX_Fraktur-Regular.woff2': KaTeXFrakturRegular,
  'KaTeX_Main-BoldItalic.woff2': KaTeXMainBoldItalic,
  'KaTeX_Main-Bold.woff2': KaTeXMainBold,
  'KaTeX_Main-Italic.woff2': KaTeXMainItalic,
  'KaTeX_Main-Regular.woff2': KaTeXMainRegular,
  'KaTeX_Math-BoldItalic.woff2': KaTeXMathBoldItalic,
  'KaTeX_Math-Italic.woff2': KaTeXMathItalic,
  'KaTeX_SansSerif-Bold.woff2': KaTeXSansSerifBold,
  'KaTeX_SansSerif-Italic.woff2': KaTeXSansSerifItalic,
  'KaTeX_SansSerif-Regular.woff2': KaTeXSansSerifRegular,
  'KaTeX_Script-Regular.woff2': KaTeXScriptRegular,
  'KaTeX_Size1-Regular.woff2': KaTeXSize1Regular,
  'KaTeX_Size2-Regular.woff2': KaTeXSize2Regular,
  'KaTeX_Size3-Regular.woff2': KaTeXSize3Regular,
  'KaTeX_Size4-Regular.woff2': KaTeXSize4Regular,
  'KaTeX_Typewriter-Regular.woff2': KaTeXTypewriterRegular,
};

let embeddedKatexCssPromise: Promise<string> | null = null;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function inlineKatexFonts(css: string): Promise<string> {
  if (typeof fetch !== 'function') return css;

  let result = css;
  await Promise.all(
    Object.entries(KATEX_FONT_URLS).map(async ([fileName, url]) => {
      try {
        const response = await fetch(url);
        if (!response.ok) return;
        const dataUrl = await blobToDataUrl(await response.blob());
        result = result.split(`url(fonts/${fileName})`).join(`url(${dataUrl})`);
      } catch {
        // Keep the relative fallback URL so a browser can still try to load
        // the font if it is served next to the exported HTML file.
      }
    })
  );

  return result;
}

function getEmbeddedKatexCss(): Promise<string> {
  if (!embeddedKatexCssPromise) {
    embeddedKatexCssPromise = inlineKatexFonts(katexCss);
  }
  return embeddedKatexCssPromise;
}

function buildCalloutCss(): string {
  return (Object.entries(CALLOUT_STYLES) as Array<
    [CalloutType, (typeof CALLOUT_STYLES)[CalloutType]]
  >)
    .map(
      ([type, style]) => `
    .docsculptor-callout-${type} {
      border-left-color: ${style.accent};
      background-color: ${style.background};
    }
    .docsculptor-callout-${type} .docsculptor-callout-title {
      color: ${style.accent};
    }`
    )
    .join('\n');
}

function buildDocumentCss(settings: PdfSettings): string {
  const { width, height } = getPageDimensionsMm(settings.pageFormat, settings.orientation);
  const { top, right, bottom, left } = settings.margins;

  return `
    :root { color-scheme: light; }
    *, *::before, *::after { box-sizing: border-box; }
    html { -webkit-text-size-adjust: 100%; }
    body {
      margin: 0;
      background: #e5e7eb;
      color: #1f2937;
      font-family: ${settings.fonts.body};
      font-size: ${settings.fontSize.body}px;
      line-height: 1.6;
    }
    .docsculptor-export-page {
      width: ${width}mm;
      min-height: ${height}mm;
      margin: 24px auto;
      padding: ${top}mm ${right}mm ${bottom}mm ${left}mm;
      background: #ffffff;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
    }
    .docsculptor-export-page img {
      max-width: 100%;
      height: auto;
      margin: 1.5em 0;
    }
    .docsculptor-export-page h1,
    .docsculptor-export-page h2,
    .docsculptor-export-page h3,
    .docsculptor-export-page h4,
    .docsculptor-export-page h5,
    .docsculptor-export-page h6 {
      font-family: ${settings.fonts.headings};
      font-weight: 700;
      line-height: 1.25;
      letter-spacing: -0.02em;
      margin: 1.6em 0 0.6em;
      color: #111827;
      break-after: avoid;
      page-break-after: avoid;
    }
    .docsculptor-export-page h1 {
      font-size: ${settings.fontSize.headings}px;
      border-bottom: 1px solid #d1d5db;
      padding-bottom: 0.2em;
    }
    .docsculptor-export-page h2 { font-size: ${settings.fontSize.headings * 0.85}px; }
    .docsculptor-export-page h3 { font-size: ${settings.fontSize.headings * 0.72}px; }
    .docsculptor-export-page h4 { font-size: ${settings.fontSize.headings * 0.62}px; }
    .docsculptor-export-page h5,
    .docsculptor-export-page h6 { font-size: ${settings.fontSize.headings * 0.55}px; }
    .docsculptor-export-page p { margin: 0 0 1em; }
    .docsculptor-export-page a { color: #2563eb; text-decoration: none; }
    .docsculptor-export-page a:hover { text-decoration: underline; }
    .docsculptor-export-page ul,
    .docsculptor-export-page ol { margin: 0 0 1em; padding-left: 1.6em; }
    .docsculptor-export-page li { margin: 0.25em 0; }
    .docsculptor-export-page li > ul,
    .docsculptor-export-page li > ol { margin-top: 0.25em; margin-bottom: 0.25em; }
    .docsculptor-export-page blockquote {
      margin: 1.5em 0;
      padding: 0.85em 1.1em;
      border-left: 4px solid #93c5fd;
      background: #f8fafc;
      color: #374151;
    }
    .docsculptor-export-page blockquote > :last-child { margin-bottom: 0; }
    .docsculptor-export-page hr {
      border: 0;
      border-top: 2px solid #d1d5db;
      margin: 2.5em 0;
      break-inside: avoid;
    }
    .docsculptor-export-page code,
    .docsculptor-export-page pre {
      font-family: ${settings.fonts.code};
      font-size: ${settings.fontSize.code}px;
    }
    .docsculptor-export-page :not(pre) > code {
      padding: 0.15em 0.35em;
      border-radius: 4px;
      background: #eff6ff;
      color: #1d4ed8;
    }
    .docsculptor-export-page pre {
      margin: 1.35em 0;
      padding: 0.95em 1.1em;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      background: #f6f8fa;
      overflow-x: auto;
      line-height: 1.5;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .docsculptor-export-page pre code {
      padding: 0;
      background: transparent;
      color: inherit;
      white-space: pre;
    }
    .docsculptor-export-page table {
      width: 100%;
      margin: 1.5em 0;
      border-collapse: collapse;
      border: 1px solid #d1d5db;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .docsculptor-export-page th,
    .docsculptor-export-page td {
      padding: 8px 12px;
      border: 1px solid #d1d5db;
      text-align: left;
      vertical-align: top;
    }
    .docsculptor-export-page th {
      background: #f3f4f6;
      font-weight: 600;
    }
    .docsculptor-export-page .docsculptor-callout {
      margin: 1.75em 0;
      padding: 0.9em 1.15em;
      border-left: 4px solid #2563eb;
      border-radius: 0 0.5rem 0.5rem 0;
      background: #eff6ff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .docsculptor-export-page .docsculptor-callout > :first-child { margin-top: 0; }
    .docsculptor-export-page .docsculptor-callout > :last-child { margin-bottom: 0; }
    .docsculptor-export-page .docsculptor-callout .docsculptor-callout-title {
      margin: 0 0 0.45em;
      font-family: ${settings.fonts.headings};
      font-size: 0.82em;
      font-weight: 700;
      letter-spacing: 0.06em;
      line-height: 1.3;
      text-transform: uppercase;
      border: 0;
    }
    ${buildCalloutCss()}
    .docsculptor-export-page .docsculptor-mermaid {
      display: flex;
      justify-content: center;
      align-items: center;
      margin: 1.75em 0;
      padding: 0.5em;
      overflow-x: auto;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .docsculptor-export-page .docsculptor-mermaid svg {
      max-width: 100%;
      height: auto;
    }
    .docsculptor-export-page .docsculptor-mermaid-error {
      display: block;
      padding: 0.85em 1.1em;
      border: 1px solid #fca5a5;
      border-left: 4px solid #dc2626;
      border-radius: 0 0.5rem 0.5rem 0;
      background: #fef2f2;
    }
    .docsculptor-export-page .docsculptor-mermaid-error-label {
      margin: 0 0 0.5em;
      color: #b91c1c;
      font-weight: 700;
    }
    .docsculptor-export-page .footnotes {
      margin-top: 3em;
      padding-top: 1em;
      border-top: 1px solid #e5e7eb;
      font-size: 0.9em;
    }
    .docsculptor-export-page .footnotes h2 {
      margin: 0 0 0.6em;
      font-size: 1em;
      color: #4b5563;
    }
    .docsculptor-export-page .footnotes ol { margin: 0; padding-left: 1.35em; }
    .docsculptor-export-page .footnotes li { margin: 0.35em 0; }
    .docsculptor-export-page .footnotes p { margin: 0; }
    .docsculptor-export-page sup a { font-weight: 600; text-decoration: none; }
    .docsculptor-export-page .docsculptor-page-break {
      display: block;
      margin: 2em 0;
      border-top: 2px dashed #9ca3af;
      height: 0;
    }
    .docsculptor-export-page .katex-display {
      margin: 1.5em 0;
      overflow: visible;
      text-align: center;
    }
    .docsculptor-export-page .katex { white-space: normal; word-break: normal; }
    .docsculptor-export-page .katex-html { overflow: visible; white-space: normal; }
    @media print {
      body { background: #ffffff; }
      .docsculptor-export-page {
        width: auto;
        min-height: 0;
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
      .docsculptor-export-page .docsculptor-page-break {
        margin: 0;
        border: 0;
        height: 0;
        break-before: page;
        page-break-before: always;
      }
    }
    @page {
      size: ${width}mm ${height}mm;
      margin: ${top}mm ${right}mm ${bottom}mm ${left}mm;
    }
  `;
}

export interface StandaloneHtmlOptions {
  title: string;
  htmlContent: string;
  settings: PdfSettings;
}

/**
 * Produces a single-file HTML document with embedded typography, highlight.js,
 * KaTeX styles, and base64 KaTeX fonts so math and code render offline.
 */
export async function buildStandaloneHtml({
  title,
  htmlContent,
  settings,
}: StandaloneHtmlOptions): Promise<string> {
  const sanitized = sanitizeHtml(htmlContent);
  const bodyHtml = await renderMermaidInHtml(sanitized, {
    dark: false,
    fontFamily: settings.fonts.body,
  });
  const embeddedKatexCss = await getEmbeddedKatexCss();
  const safeTitle = escapeHtml(title || 'Untitled Document');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="generator" content="DocSculptor" />
<title>${safeTitle}</title>
<style>
${githubHighlightCss}
</style>
<style>
${embeddedKatexCss}
</style>
<style>
${buildDocumentCss(settings)}
</style>
</head>
<body>
<article class="docsculptor-export-page">
${bodyHtml}
</article>
</body>
</html>
`;
}

/** Resets the cached font-inlined stylesheet (used by tests). */
export function resetStandaloneAssetCache(): void {
  embeddedKatexCssPromise = null;
}
