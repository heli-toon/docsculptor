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
- [ ] Run TypeScript and production build checks (`npm run build`) with zero errors.
- [ ] Run ESLint (`npm run lint`) with zero warnings/errors.
- [ ] Add a test runner (e.g., `vitest` + `@testing-library/react`) since `package.json` currently has no `test` script, and write unit tests for:
  - [ ] `inferFileName` utility (ATX `#`, Setext, HTML `<h1>`, formatting removal, unsafe chars, empty/no-heading fallback).
  - [ ] Font registry & `Settings` component option rendering (confirming Arial in body fonts and code font controls).
  - [ ] `Preview` dark-mode `<hr>` rendering check.

---

## Phase 5: Recommended Extra Features to Benefit DocSculptor

Based on the current architecture (`src/types/index.ts`, `ideas.txt`, `App.tsx`, `Settings.tsx`, `usePdfExport.ts`), these high-value additions fit naturally into the codebase:

### 1. Quick Wins (High Impact, Low Effort)
- [ ] **Wire Up Unused `PdfSettings` Fields (`headerText`, `footerText`, `includeCoverPage`)**
  - These fields are already defined in `src/types/index.ts` and initialized in `src/App.tsx`, but have no controls in `Settings.tsx` or rendering logic in `usePdfExport.ts` / `useTextPdfExport.ts`. Adding custom running headers/footers (with optional `{{title}}`, `{{page}}`, `{{totalPages}}`, `{{date}}` variables) and a clean Cover Page generator unlocks major document polish immediately.
- [ ] **Persist Export Settings in `localStorage`**
  - Save and restore `settings` (fonts, page format, margins, export mode) automatically so users don't reconfigure preferences on every reload.
- [ ] **Replace Native `alert()` Calls with Toast Notifications**
  - `src/App.tsx` currently uses `alert()` for draft save feedback and export errors. Non-blocking toast notifications will make `Ctrl+S`, `Ctrl+E`, and validation feedback feel modern and smooth.
- [ ] **Editable Document Filename in Toolbar / Paste Panel**
  - Complement Phase 2's heading inference by letting users click the filename in `Toolbar.tsx` to rename it before PDF export.
- [ ] **Copy Rendered HTML / Print Preview Shortcut**
  - Add a quick button in `Preview.tsx` to copy sanitized HTML or invoke clean `@media print` browser printing.

### 2. Core Workflow Upgrades (Medium Effort)
- [ ] **Live-Editing Split Mode & Auto-Preview**
  - Currently `PasteInput.tsx` uses a static `<textarea>` and requires clicking **Preview** on every edit. Adding a debounced "Live Auto-Preview" toggle (plus basic Markdown formatting toolbar buttons and word/character/reading-time stats) turns DocSculptor into a true Markdown studio.
- [ ] **Auto-Save Drafts & Recent Documents History**
  - Upgrade manual `Ctrl+S` single-draft storage in `App.tsx` to automatic debounced draft persistence and a recent documents list.
- [ ] **Document Styling Presets / Templates**
  - Offer one-click typography + margin + TOC presets (*Technical Spec*, *Academic Paper*, *Minimalist Brief*, *Resume*) that populate `PdfSettings`—and allow saving custom user presets.
- [ ] **Page Break Preview & Manual Page Break Support**
  - Render visual A4/Letter/Legal page boundaries in `Preview.tsx` (optional "Print Layout View" toggle) and support an explicit page-break marker (e.g., `<!-- pagebreak -->` or `\newpage`) respected by both Image and Text PDF exports.

### 3. Rich Content & Export Capabilities (Longer Term)
- [ ] **Mermaid Diagrams & Callouts/Admonitions**
  - Support `mermaid` fenced code blocks (flowcharts, sequence diagrams) and GitHub-style alerts (`> [!NOTE]`, `> [!WARNING]`) in `useMarkdown.ts` and `Preview.tsx`.
- [ ] **True Custom Font Embedding in Text PDF Mode**
  - Support embedding `.ttf` font subsets (like Arial/Liberation Sans, Inter, JetBrains Mono) into `jsPDF` VFS so Text PDF exports retain exact typography and full Unicode/emoji coverage instead of stripping special characters in `useTextPdfExport.ts`.
- [ ] **Multi-Format Export & Batch Queue**
  - Export clean standalone `.html` (with embedded CSS/KaTeX), `.md`, or `.docx`, and support dropping multiple `.md` files for batch PDF generation packaged as a `.zip`.
