# DocSculptor — Way Forward & Implementation Roadmap

This roadmap breaks down the requested fixes, enhancements, and recommended next features into clear phases with checkable deliverables and verification criteria grounded in the current codebase.

---

## Phase 1: Quick Bug Fix — Dark Mode Horizontal Rule (`---`) Visibility

### Context & Root Cause
- Markdown `---` renders as an `<hr>` element in the preview.
- In `src/App.tsx`, the preview container uses `bg-white dark:bg-gray-800`.
- In `src/components/Preview.tsx`, the preview wrapper applies `[&&_hr]:border-gray-200 dark:[&&_hr]:border-gray-800 [&&_hr]:my-12`. Because `dark:border-gray-800` matches the `dark:bg-gray-800` container background, `<hr>` dividers become invisible in dark mode while remaining visible in light mode and PDF exports.

### Deliverables
- [x] Update `<hr>` styling in `src/components/Preview.tsx` so horizontal rules have visible contrast in dark mode (e.g., `dark:[&&_hr]:border-gray-600` or an explicit `.dark .preview-content hr` rule with sufficient contrast against `gray-800`).
- [x] Ensure `---`, `***`, and `___` Markdown dividers render consistently with clear vertical spacing (`my-8` / `my-12`) in both light and dark modes.
- [x] Audit adjacent dark-mode divider/border styles in `src/components/Preview.tsx` (such as `.preview-content h1` `border-bottom: 1px solid #ccc;` and highlight.js dark theme media query vs `.dark` class toggle) so preview styling matches theme state reliably.

### Acceptance Check
- [x] Paste or upload Markdown containing `---` between paragraphs, toggle Light/Dark mode via `ThemeToggle`, and confirm the horizontal rule is clearly visible in both modes and in Image/Text PDF exports.

---

## Phase 2: Smart Filename Inference from Pasted Markdown (and HTML)

### Context & Current State
- In `src/App.tsx`, `handlePastePreview` currently sets `name: \`pasted-content.${type === 'markdown' ? 'md' : 'html'}\``.
- `handleExport` strips the extension from `currentFile.name`, causing all pasted documents to export as `pasted-content.pdf`.

### Deliverables
- [x] Create a dedicated helper (e.g., `src/utils/inferFileName.ts`) to extract a document title from pasted content:
  - [x] For Markdown: detect the first ATX H1 (`# Heading Title`) or Setext H1 (`Heading Title\n===`), ignoring leading blank lines or optional YAML frontmatter (`--- ... ---`).
  - [x] For HTML: detect the first `<h1>...</h1>` (or fallback `<title>...</title>`).
  - [x] Strip inline Markdown/HTML formatting (e.g., `**bold**`, `*italic*`, `` `code` ``, `[text](url)` -> `text`, images/HTML tags).
  - [x] Sanitize filesystem-unsafe characters (`/ \ : * ? " < > |`), collapse extra whitespace, limit length cleanly (e.g., max 80–100 chars), and fall back to `pasted-content` if no heading is found or the sanitized result is empty.
- [x] Wire the helper into `handlePastePreview` in `src/App.tsx` so `currentFile.name` reflects the inferred name (e.g., `My Project Plan.md` or `my-project-plan.md`).
- [x] Verify `Toolbar.tsx` displays the inferred filename and `handleExport` saves the PDF using that inferred base name (e.g., `My Project Plan.pdf`).
- [x] *(Optional UX polish)* Allow the user to edit/override the document filename directly in `PasteInput.tsx` or `Toolbar.tsx` before exporting.

### Acceptance Check
- [x] Paste `# Quarterly Architecture Review\n\nSome content` -> preview -> Toolbar shows inferred filename and Export PDF downloads `Quarterly Architecture Review.pdf` (or slugified equivalent).
- [x] Paste Markdown with no `#` heading or with special characters (`# API v2: Auth / Tokens?`) -> safely falls back or strips invalid filename characters without export errors.

---

## Phase 3: Typography Expansion — Add Arial to Body Fonts & New Font Options

### Context & Current State
- In `src/components/Settings.tsx`, the **Body Font** `<select>` only includes `system-ui, sans-serif`, `Georgia, serif`, and `Times, serif`—**Arial** is present in **Heading Font** (`Arial, sans-serif`) but missing from **Body Font**.
- `PdfSettings.fonts.code` and `PdfSettings.fontSize.code` exist in `src/types/index.ts`, `src/App.tsx`, `src/components/Preview.tsx`, and `src/hooks/usePdfExport.ts`, but `Settings.tsx` currently has no UI controls for selecting the code font family or code font size.
- In `src/hooks/useTextPdfExport.ts`, `pdf.setFont('helvetica', ...)` and `pdf.setFont('courier', 'normal')` are currently hardcoded rather than mapped from `settings.fonts`.

### Deliverables
- [x] Create a centralized font registry (e.g., `src/constants/fonts.ts`) defining curated font stacks for **Body**, **Headings**, and **Code** (so options are never duplicated across components).
- [x] Add `Arial, Helvetica, sans-serif` (or `Arial, sans-serif` matching headings) to **Body Font** options in `src/components/Settings.tsx`.
- [x] Add new font families across categories:
  - [x] **Sans-Serif (Body & Headings):** System Sans, Arial, Inter, Roboto / Open Sans, Verdana / Tahoma, Helvetica Neue.
  - [x] **Serif (Body & Headings):** Georgia, Times / Times New Roman, Merriweather, Lora / Garamond.
  - [x] **Monospace (Code blocks & inline code):** Monaco, JetBrains Mono, Fira Code, Source Code Pro, Courier New.
- [x] Load any non-system web fonts (e.g., Inter, Merriweather, Lora, JetBrains Mono, Fira Code) via Google Fonts in `index.html` or self-hosted `@fontsource/*` packages (recommended for offline PWA support in `public/sw.js`).
- [x] Add **Code Font** selector and **Code Size** slider in `src/components/Settings.tsx` using existing `settings.fonts.code` and `settings.fontSize.code` state.
- [x] Update `src/hooks/useTextPdfExport.ts` to map selected font families to jsPDF's built-in fonts (`helvetica`, `times`, `courier`) so Text PDF mode reflects serif vs sans-serif vs monospace choices instead of hardcoding `helvetica`.
- [x] Confirm `usePdfExport.ts` (Image Mode) renders the selected web fonts cleanly (wait for `document.fonts.ready` before `html2canvas` capture).

### Acceptance Check
- [ ] Select **Arial** as the Body Font in Export Settings and verify both the Live Preview and exported Image PDF render body text in Arial.
- [ ] Switch between sans-serif, serif, and new code fonts; confirm Preview updates immediately, Image PDF preserves typography, and Text PDF uses the corresponding font family (`helvetica` / `times` / `courier`).

---

## Phase 4: Verification, Quality & Regression Checks

### Deliverables
- [x] Run TypeScript and production build checks (`npm run build`) with zero errors.
- [x] Run ESLint (`npm run lint`) with zero warnings/errors.
- [x] Add a test runner (e.g., `vitest` + `@testing-library/react`) since `package.json` currently has no `test` script, and write unit tests for:
  - [x] `inferFileName` utility (ATX `#`, Setext, HTML `<h1>`, formatting removal, unsafe chars, empty/no-heading fallback).
  - [x] Font registry & `Settings` component option rendering (confirming Arial in body fonts and code font controls).
  - [x] `Preview` dark-mode `<hr>` rendering check.

---

## Phase 5: UX Polish, Settings Persistence & Non-Blocking Feedback

### Context & Current State
- `settings` in `src/App.tsx` resets to defaults on every page reload instead of persisting user preferences.
- `handleExport` and `handleSaveDraft` in `src/App.tsx` currently call native `alert()`, which blocks interaction during `Ctrl+E` / `Ctrl+S` workflows.
- `src/components/Preview.tsx` has a Clear Preview button, while `ideas.txt` highlights quick-win clipboard copy and browser print preview support. (Note: inline filename renaming in `src/components/Toolbar.tsx` was completed as part of Phase 2.)

### Deliverables
- [x] **Persist Export Settings in `localStorage`:**
  - [x] Store `PdfSettings` under a versioned key (e.g., `docsculptor_settings_v1`) and restore on startup in `src/App.tsx` using a deep-merge helper against default settings so newly added fields never break older saved configs.
  - [x] Add a **Reset to Defaults** action in `src/components/Settings.tsx`.
- [x] **Toast Notification System:**
  - [x] Build a lightweight toast component/hook (e.g., `src/components/Toast.tsx` / `src/hooks/useToast.ts`) supporting `success`, `info`, and `error` variants with auto-dismiss and accessible `role="status"` / `aria-live="polite"`.
  - [x] Replace `alert()` calls in `src/App.tsx` (`handleExport`, `handleSaveDraft`) and surface actionable export/validation errors cleanly.
- [x] **Preview Quick Actions (Copy HTML & Print Preview):**
  - [x] Add a **Copy HTML** button in `src/components/Preview.tsx` that copies sanitized HTML (`sanitizeHtml`) via `navigator.clipboard.writeText` with toast confirmation.
  - [x] Add a **Print** button and `@media print` stylesheet rules in `src/index.css` so browser print/save-as-PDF hides the `Toolbar`, upload/paste column, and `Settings` drawer cleanly.

### Acceptance Check
- [ ] Change Body Font, margins, and Export Mode in `Settings.tsx`, reload the page, and confirm all settings persist accurately.
- [ ] Press `Ctrl+S` with and without active content and confirm non-blocking toast notifications appear instead of browser `alert()` dialogs.
- [ ] Click **Copy HTML** and **Print** in `Preview.tsx` and verify clean clipboard HTML output and print-only document layout.

---

## Phase 6: Running Headers, Footers & Cover Page Generation

### Context & Current State
- `PdfSettings` in `src/types/index.ts` already defines `headerText`, `footerText`, and `includeCoverPage`, and `src/App.tsx` initializes them (`''`, `''`, `false`).
- `src/components/Settings.tsx` currently renders controls only for `includeTableOfContents` and `includePageNumbers`, and neither `src/hooks/usePdfExport.ts` nor `src/hooks/useTextPdfExport.ts` renders custom headers, footers, or a cover page.

### Deliverables
- [x] **Document Metadata & Token Helper:**
  - [x] Create a shared helper (e.g., `src/utils/pdfTokens.ts`) to resolve template variables in `headerText` and `footerText`: `{{title}}`, `{{page}}`, `{{totalPages}}`, and `{{date}}`.
  - [x] Optionally extend `PdfSettings` (e.g., `coverSubtitle?: string`, `coverAuthor?: string`) with backward-compatible defaults.
- [x] **Settings UI Controls:**
  - [x] Add **Cover Page** toggle (and optional subtitle/author inputs when enabled) under **Document Features** in `src/components/Settings.tsx`.
  - [x] Add **Header Text** and **Footer Text** inputs with inline token hints (`{{title}}`, `{{page}}`, `{{totalPages}}`, `{{date}}`).
- [x] **Export Rendering (Image & Text Modes):**
  - [x] Update `exportImageToPdf` in `src/hooks/usePdfExport.ts` to prepend a styled Cover Page when `includeCoverPage` is enabled and render running headers/footers across pages without colliding with `includePageNumbers`.
  - [x] Update `exportTextToPdf` in `src/hooks/useTextPdfExport.ts` to render the Cover Page and running headers/footers consistently, respecting `margins` and suppressing running headers/footers on the cover page when appropriate.

### Acceptance Check
- [ ] Enable **Cover Page** and set `headerText` to `{{title}}` and `footerText` to `Page {{page}} of {{totalPages}}`.
- [ ] Export in both **Image Mode** and **Text Mode** and verify the cover page precedes the document/TOC and headers/footers resolve accurately on every content page.

---

## Phase 7: Live Editing Studio, Auto-Save & Recent Documents History

### Context & Current State
- `src/components/PasteInput.tsx` uses a plain `<textarea>` with manual **Preview** submission and maintains its own local `content` state disconnected from files loaded via `src/components/FileUpload.tsx`.
- `src/App.tsx` only persists a single `docsculptor_draft` entry in `localStorage` when the user presses `Ctrl+S`.

### Deliverables
- [x] **Live Auto-Preview & Editor Synchronization:**
  - [x] Add a **Live Preview** toggle (debounced ~250–300ms) in `src/components/PasteInput.tsx` so edits update `Preview.tsx` automatically without clicking **Preview** each time.
  - [x] Synchronize uploaded file content into the editor pane so users can inspect and edit uploaded `.md` or `.html` files directly.
  - [x] Add a compact Markdown formatting toolbar (Bold, Italic, Heading, Code Block, Link, Table, Horizontal Rule) and live document stats (word count, character count, estimated reading time).
- [x] **Auto-Save Drafts & Recent Documents History:**
  - [x] Automatically save the active document to `localStorage` (`docsculptor_draft`) on a debounced interval while preserving manual `Ctrl+S` feedback.
  - [x] Maintain a **Recent Documents** list (e.g., last 8–10 documents in `localStorage` with a safe size cap, title, type, and timestamp) accessible from a quick switcher in `Toolbar.tsx` or `FileUpload.tsx` with restore and remove actions.

### Acceptance Check
- [ ] Upload a `.md` file, edit a heading in the editor with Live Preview enabled, and verify `Preview.tsx` updates smoothly without re-uploading.
- [ ] Refresh the browser and confirm the last active draft is restored automatically and previous documents are selectable from **Recent Documents**.

---

## Phase 8: Document Styling Presets, Print Layout View & Page Breaks

### Context & Current State
- Typography, margins, page size, and TOC options in `src/components/Settings.tsx` must currently be configured one field at a time.
- `src/components/Preview.tsx` displays a continuous scrollable container with no visual representation of `A4` / `Letter` / `Legal` page boundaries or explicit page-break directives.

### Deliverables
- [x] **Document Styling Presets & Custom Templates:**
  - [x] Create a preset registry (e.g., `src/constants/presets.ts`) with curated presets (*Technical Spec*, *Academic Paper*, *Minimalist Brief*, *Resume*) that apply coordinated font families, sizes, margins, and TOC defaults to `PdfSettings`.
  - [x] Allow saving and deleting custom user presets in `localStorage` from `src/components/Settings.tsx`.
- [x] **Print Layout View in Preview:**
  - [x] Add an optional **Page View** toggle in `src/components/Preview.tsx` that renders the preview inside scaled `A4` / `Letter` / `Legal` page-width frames reflecting `orientation` and `margins`.
- [x] **Explicit Manual Page Break Support:**
  - [x] Support `<!-- pagebreak -->` (and/or `\newpage`) in `src/hooks/useMarkdown.ts`, transforming it into a safe page-break marker permitted by `src/utils/sanitizeHtml.ts`.
  - [x] Render a clear visual page-break divider in `Preview.tsx` and honor page-break markers in both `usePdfExport.ts` (Image Mode) and `useTextPdfExport.ts` (Text Mode).

### Acceptance Check
- [ ] Apply the *Academic Paper* preset in `Settings.tsx` and verify fonts, sizes, and margins update across Preview and PDF export.
- [ ] Insert `<!-- pagebreak -->` between two sections and confirm both Image Mode and Text Mode exports start the second section on a new PDF page.

---

## Phase 9: Rich Markdown Content — Mermaid Diagrams, Callouts & Footnotes

### Context & Current State
- `src/hooks/useMarkdown.ts` currently uses `unified` with `remark-gfm`, `remark-breaks`, `remark-emoji`, `remark-math`, `remark-toc`, `rehype-katex`, and `rehype-highlight`, and passes all output through `sanitizeHtml` in `src/utils/sanitizeHtml.ts`.
- `ideas.txt` highlights Mermaid diagrams, callouts/admonitions, and footnotes as core content enhancements.

### Deliverables
- [x] **GitHub-Style Callouts / Admonitions:**
  - [x] Support `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, and `> [!CAUTION]` blockquotes in `src/hooks/useMarkdown.ts`.
  - [x] Add matching callout styles in `src/components/Preview.tsx` (light and dark modes), `src/hooks/usePdfExport.ts`, and cleanly formatted callout labels in `src/hooks/useTextPdfExport.ts`.
- [x] **Mermaid Diagram Rendering:**
  - [x] Lazy-load `mermaid` so initial bundle size remains small, rendering `mermaid` fenced code blocks into SVG diagrams in `Preview.tsx` and `usePdfExport.ts` (with clear fallback rendering or notice in Text Mode).
  - [x] Re-render diagrams cleanly when switching Light/Dark theme via `ThemeToggle.tsx`.
- [x] **Footnotes Polish & Sanitization Audit:**
  - [x] Verify `remark-gfm` footnote output (`section.footnotes`, back-links, IDs) passes through `src/utils/sanitizeHtml.ts` intact without relaxing XSS rules (`ALLOW_DATA_ATTR: false`, safe URI regex).
  - [x] Style footnotes cleanly in `Preview.tsx`, `usePdfExport.ts`, and `useTextPdfExport.ts`.

### Acceptance Check
- [ ] Render a document containing a `> [!WARNING]` callout, a `mermaid` flowchart, and GFM footnotes `[^1]`; verify dark/light preview rendering and Image Mode PDF export fidelity.

---

## Phase 10: True Custom Font Embedding & Offline Asset Reliability

### Context & Current State
- `src/hooks/useTextPdfExport.ts` maps all 17 font options in `src/constants/fonts.ts` down to jsPDF's 3 built-in standard fonts (`helvetica`, `times`, `courier`), and `cleanText` strips emojis and many Unicode characters to avoid WinAnsi encoding corruption.
- `src/components/Preview.tsx` loads Highlight.js and KaTeX stylesheets from external CDNs (`cdnjs.cloudflare.com` and `cdn.jsdelivr.net`), whereas `public/sw.js` only caches same-origin requests—leaving syntax highlighting and math styling degraded offline.

### Deliverables
- [x] **Self-Hosted Preview Assets for Full Offline PWA Support:**
  - [x] Replace external CDN `<link>` tags in `src/components/Preview.tsx` with local CSS imports from `katex` (already in `package.json`) and local Highlight.js theme CSS so `public/sw.js` caches all preview styles offline.
  - [x] Move KaTeX, Highlight.js light theme, and Bootstrap Icons styles into `src/styles/preview-assets.ts` and inject the Highlight.js dark theme from bundled CSS (`?raw`) only while dark mode is active.
- [x] **TTF Font Embedding in Text PDF Mode:**
  - [x] Bundle or lazy-load `.ttf` font files (e.g., Inter, Roboto, Merriweather, Lora, JetBrains Mono, Liberation Sans/Serif/Mono) and register them into `jsPDF` VFS (`pdf.addFileToVFS` / `pdf.addFont`) in `src/hooks/useTextPdfExport.ts` on demand.
  - [x] Bundle the real `Inter` TTF for exact Inter output and map the remaining registry families to three bundled, metric-compatible Liberation TTF families (Sans/Serif/Mono) in `src/constants/pdfFonts.ts` + `src/utils/pdfFontEmbedding.ts`, fetched lazily and cached for repeated exports.
  - [x] Add an automated verification test or fallback path to `helvetica`/`times`/`courier` if a font file fails to load.
- [x] **Expanded Unicode Support in Text PDF Mode:**
  - [x] Relax `cleanText` in `src/hooks/useTextPdfExport.ts` when an embedded Unicode-capable TTF font is active so accented characters, em-dashes, arrows, and technical symbols render accurately instead of being stripped.
  - [x] Apply the same Unicode-aware sanitization to cover pages and running headers/footers in `src/utils/pdfTokens.ts` / `src/utils/pdfPageChrome.ts` when an embedded font is active.

### Acceptance Check
- [x] Disable network access in DevTools (offline mode) and verify KaTeX equations, code syntax highlighting, and `@fontsource/*` fonts still render in `Preview.tsx`.
- [x] Export a document containing accented characters (`é`, `ü`, `—`, `→`) in Text Mode with **Inter** selected and verify the PDF embeds the Inter font and preserves Unicode text.

---

## Phase 11: Multi-Format Export & Batch Processing Queue

### Context & Current State
- `src/components/FileUpload.tsx` currently processes only `files[0]`, and `src/App.tsx` tracks a single `currentFile` exported exclusively as PDF via `usePdfExport.ts`.
- `ideas.txt` prioritizes **Batch Processing** and **Export Format Expansion** as top high-impact milestones.

### Deliverables
- [ ] **Multi-Format Single-Document Export:**
  - [ ] Add an export format menu alongside **Export PDF** in `src/components/Toolbar.tsx` supporting:
    - [ ] Standalone `.html` (with embedded theme styles, typography CSS, and KaTeX styles).
    - [ ] Source `.md` download (especially useful after editing pasted or uploaded content).
    - [ ] `.docx` export for Office compatibility.
- [ ] **Multi-File Upload & Batch PDF Queue:**
  - [ ] Update `src/components/FileUpload.tsx` to accept multiple `.md` / `.markdown` / `.html` files into a managed queue (add, reorder/remove, clear, and preview any queued item).
  - [ ] Implement a batch export runner with per-file progress, error isolation (one bad file does not abort the batch), and duplicate filename deduplication.
  - [ ] Package generated PDFs into a single downloadable `.zip` archive (e.g., using `jszip`).

### Acceptance Check
- [ ] Export a document as standalone `.html` and open it offline in a new browser tab to verify styling and math rendering are self-contained.
- [ ] Drop 3+ Markdown files onto `FileUpload.tsx`, run batch export, and verify a `.zip` containing all uniquely named PDFs downloads cleanly with accurate progress reporting.
