# DocSculptor — Way Forward & Implementation Roadmap

This roadmap records the issues found while exporting `mdfeatureshowcase/showcase.md` and comparing the generated `mdfeatureshowcase/results.pdf` (A4, 15 pages, Image PDF mode, default settings) against the Markdown that should have been rendered. Items are grouped by root cause so each phase can be implemented and verified independently.

---

## Phase 1: Restore Markdown Typography in the Live Preview

### Context & Root Cause
- `src/components/Preview.tsx` relies on Tailwind Typography classes (`prose prose-lg`, `prose-headings:*`, `prose-a:*`, `prose-code:*`, `prose-pre:*`, `prose-blockquote:*`) around the preview content.
- `@tailwindcss/typography` is listed in `package.json`, but `src/index.css` never registers it for Tailwind v4 (no `@plugin "@tailwindcss/typography";`). The built CSS contains zero `.prose` rules.
- As a result, the live preview currently renders list items with `list-style: none` and `padding-left: 0`, blockquotes with no border/background/padding, links with no accent color or underline, and inline/code blocks with no background or border.
- Heading sizing in `Preview.tsx` only defines `h1`, `h2`, and `h3`; `h4`, `h5`, and `h6` inherit the body size (H4 is currently the same 14px as body text).

### Deliverables
- [ ] Register the typography plugin in `src/index.css` (`@plugin "@tailwindcss/typography";`) or replace the inert `prose` utility classes with explicit `.preview-content` rules.
- [ ] Explicitly style `ul`, `ol`, `li`, and nested lists in the preview: visible `disc`/`decimal` markers, correct `padding-left`, indentation per nesting depth, and compact margins.
- [ ] Add GFM task-list styling (checkbox alignment, no bullet marker, completed-item styling) for `- [ ]` / `- [x]`.
- [ ] Style blockquotes with a visible left border, tinted background, horizontal padding, and spacing.
- [ ] Style links with accent color and underline/hover treatment in both light and dark modes.
- [ ] Style inline code with background, padding, radius, and readable code color.
- [ ] Style fenced `pre` blocks with background, border, radius, padding, and horizontal overflow handling.
- [ ] Add distinct `h4`, `h5`, and `h6` font sizes/weights/margins so the full heading hierarchy is visible.
- [ ] Confirm no dark-mode regressions for the new list, blockquote, link, and code styles.

### Acceptance Check
- [ ] Open `showcase.md` in the live preview and confirm Sections 3, 6, 14, 16, and 18 show bullets/numbers with correct nesting, blockquotes have a left accent bar, links are blue/underlined, inline code has a chip background, and code blocks have a distinguishable panel.
- [ ] Confirm H1 through H6 decrease in size progressively and are visually distinct from body text.

---

## Phase 2: Make Image PDF Export Match the Preview

### Context & Root Cause
- `exportImageToPdf` in `src/hooks/usePdfExport.ts` builds a bare `<div>` from the rendered HTML and only applies a handful of inline styles (`fontFamily`, `fontSize`, `color`, plus manual heading/code/table rules).
- The export element never receives the `.preview-content` or `prose` classes, so none of the preview CSS applies. The generated PDF therefore loses list markers/indentation, blockquote styling, link styling, inline-code backgrounds, fenced-code panels, and the H1 bottom border.
- The heading loop sets every heading to the same `settings.fontSize.headings` value and weight `600`, so H1–H6 all render at 24px in the export.
- `showcase.md` section 1 visibly confirms the problem: “Heading 1” through “Heading 4” are all the same size on page 1 of `results.pdf`.

### Deliverables
- [ ] Clone the actual `.preview-content` element (with its computed styles and classes) for export, or generate the export element with the same classes and inject the same preview stylesheet.
- [ ] Apply per-level heading sizes, weights, margins, and the H1 border-bottom to the export element so it matches the preview.
- [ ] Render list markers explicitly for image export. html2canvas does not paint `::marker`, so use inline `::before` bullets/numbers or a marker element that survives rasterization.
- [ ] Preserve nested-list indentation and ordered-list numbering in the exported image.
- [ ] Preserve blockquote border/background, link color/underline, inline-code chip styling, and fenced-code panel styling in the exported image.
- [ ] Keep task-list checkboxes visible in the exported image.
- [ ] Verify internal and external link annotations still align with the visible link text after the style changes.

### Acceptance Check
- [ ] Export `showcase.md` and compare it to the preview: Sections 1, 3, 6, 14, 16, and 18 must show the same heading hierarchy, bullets/numbers, blockquote bar, link styling, inline-code chips, and code-block panels as the preview.
- [ ] Confirm the H1 underline and the H1→H6 size progression are present in the exported PDF.

---

## Phase 3: Fix Code-Block Overflow and Captured Scrollbars

### Context & Root Cause
- Image export sets code fonts and margins but does not wrap long code lines. In `results.pdf` page 5, the Python snippet is clipped at the right page edge (`return f"Hello…` is cut off).
- The export container can overflow horizontally without clipping, so html2canvas captures horizontal scrollbars inside the PDF (visible at the bottom of pages 10, 13, 14, and 15).
- Long HTML/SQL lines and the combined Python snippet also exceed the printable width.

### Deliverables
- [ ] Apply `white-space: pre-wrap`, `overflow-wrap: anywhere`, `word-break: break-word`, `max-width: 100%`, and `box-sizing: border-box` to exported `pre`/`code` elements.
- [ ] Constrain the export container to the printable content width and remove any accidental horizontal overflow.
- [ ] Hide scrollbars during capture (`overflow: hidden`, `scrollbar-width: none`, and `::-webkit-scrollbar { display: none; }` on the export clone).
- [ ] Keep code-block padding inside the page width so wrapped lines do not collide with the border.
- [ ] Confirm Text PDF mode also wraps long code lines instead of clipping them.

### Acceptance Check
- [ ] Export `showcase.md` and confirm every line of the Python, JavaScript, HTML, SQL, and Bash snippets is fully visible.
- [ ] Confirm no scrollbar or horizontal overflow artifact appears on any PDF page.

---

## Phase 4: Table Pagination, Alignment, and Column Sizing

### Context & Root Cause
- The image exporter marks the entire `<table>` as `pageBreakInside: 'avoid'`, but long tables still split across pages. When they split, the `<thead>` header is not repeated; page 14 of `results.pdf` starts with “Italic” and no column headers.
- Table cells are left-aligned regardless of the GFM alignment markers, and the showcase alignment table currently renders all three columns left-aligned.
- Text PDF mode assigns every column the same width (`colWidth = (maxWidth - 10) / numCols`), causing awkward mid-word wraps such as “Implementation-depend / ent”.
- A table header can be stranded at the bottom of a page while its rows continue on the next page.

### Deliverables
- [ ] Parse and apply GFM alignment markers (`:---`, `:---:`, `---:`) to `th`/`td` in preview, Image PDF, and Text PDF.
- [ ] Allow tables to break between rows, not inside a row (`tr { break-inside: avoid; }`), while keeping the header with the first rows.
- [ ] Repeat the `<thead>` on every continuation page in Image PDF and Text PDF.
- [ ] Auto-size Text PDF columns from content width (with sensible min/max constraints) instead of dividing the page equally.
- [ ] Prevent orphaned table headers at page bottoms.
- [ ] Add a regression test that paginates a table longer than one page and asserts the header appears on each page.

### Acceptance Check
- [ ] The Section 8 alignment table centers the middle column and right-aligns the last column.
- [ ] The Section 20 compatibility table that spans pages 13–15 repeats its “Feature / Standard Markdown / ChatGPT rendering” header on each page.
- [ ] No cell text is broken in the middle of a word in Text PDF mode.

---

## Phase 5: Improve Page Breaking and Remove Large Blank Gaps

### Context & Root Cause
- `usePdfExport.ts` uses `pagebreak.mode: ['avoid-all', 'css', 'legacy']`. `avoid-all` pushes whole blocks to the next page, producing large blank areas.
- `results.pdf` has 15 pages for a 10.7 KB document; pages 1, 3, 4, 6, 7, 9, 10, 12, and 13 end with large empty regions.
- Headings such as “2. Text Formatting”, “Complex Table”, “17. Emoji and Unicode”, and “Example Response” are stranded at the bottom of a page while their content starts on the next page.

### Deliverables
- [ ] Replace `avoid-all` with targeted `avoid` selectors for headings-with-next-content, `pre`, `blockquote`, callouts, images, and table rows.
- [ ] Add `break-after: avoid` / `page-break-after: avoid` to headings so they stay with the following paragraph, table, or code block.
- [ ] Allow long tables, lists, and code blocks to split across pages instead of forcing them onto one page.
- [ ] Add orphan/widow control for paragraphs and list items.
- [ ] Preserve support for explicit `<!-- pagebreak -->` markers after the pagination changes.
- [ ] Re-check the exported page count and target a reasonable reduction without content loss.

### Acceptance Check
- [ ] Export `showcase.md` and confirm no page has an unexplained blank gap larger than roughly one third of the page.
- [ ] Confirm no heading is left alone at the bottom of a page.
- [ ] Confirm manual page breaks still start a new page.

---

## Phase 6: Support ChatGPT/Pandoc-Style Math Delimiters

### Context & Root Cause
- `showcase.md` section 10 uses `\(...\)` for inline math and `\[...\]` for display math, with doubled backslashes and escaped underscores in some expressions.
- `src/hooks/useMarkdown.ts` uses `remark-math`, which expects `$...$` / `$$...$$`. The current PDF prints the raw LaTeX on page 7 instead of rendering KaTeX.
- The source also contains `\sum\_{i=1}^{n}`, `\\\` matrix row separators, and `\,` spacing commands, so delimiter normalization must not corrupt the LaTeX payload.

### Deliverables
- [ ] Add a preprocessing/plugin step that converts `\(...\)` to inline math and `\[...\]` to display math before `remark-math`.
- [ ] Handle the escaped forms (`\_`, `\\`, `\*`) correctly so the rendered math is not altered.
- [ ] Skip normalization inside fenced code blocks, inline code spans, and existing `$...$` math to avoid double conversion.
- [ ] Add unit tests for inline/display math, fractions, square roots, summations, matrices, integrals, and escaped underscores.
- [ ] Confirm the Image PDF path includes the KaTeX stylesheet and renders the equations.
- [ ] Keep the Text PDF fallback notice for math instead of dumping raw LaTeX.

### Acceptance Check
- [ ] Section 10 of `showcase.md` renders the quadratic formula, Pythagorean theorem, Gaussian distribution, summation, matrix, and integral as typeset math in the preview and Image PDF.
- [ ] No raw `\(`, `\[`, `\frac`, or `\begin{bmatrix}` text appears in the exported PDF.
- [ ] Text PDF mode still shows its clear math placeholder rather than raw LaTeX.

---

## Phase 7: Fix Text PDF Fidelity and Embedded-Font Output

### Context & Root Cause
- `processInlineText` in `src/hooks/useTextPdfExport.ts` flattens an element to plain text, so bold, italic, strikethrough, and inline-code styling are lost in Text PDF mode.
- `cleanText` removes emojis and pictographs unconditionally; the Section 17 emoji table renders with a blank Symbol column in Text PDF mode.
- Table columns use equal widths, headers are not repeated, and external links are not emitted as annotations.
- The embedded TTF fonts produce Poppler warnings (`Unknown character collection 'Adobe-Identity-H'`) and text extraction can be unreliable, which suggests malformed or incomplete font CMap/ToUnicode data.

### Deliverables
- [ ] Walk inline nodes instead of flattening to a single string, preserving bold/italic/strikethrough runs with the correct jsPDF font style.
- [ ] Replace stripped emojis with readable fallback labels or a supported glyph strategy instead of leaving empty cells.
- [ ] Auto-size table columns, repeat table headers, and keep rows from splitting across pages.
- [ ] Add external link annotations for non-internal URLs.
- [ ] Verify embedded TTF output in Poppler, Chrome, and Acrobat; ensure no `Adobe-Identity-H` character-collection errors.
- [ ] Confirm copied/extracted text contains accented characters, em dashes, and arrows correctly.
- [ ] Add regression tests for inline emphasis, emoji fallback, repeated headers, and font CMap validity.

### Acceptance Check
- [ ] Text PDF export of `showcase.md` shows bold/italic text in Sections 2 and 16 instead of plain text.
- [ ] The Section 17 emoji table has non-empty Symbol cells or a deliberate fallback label.
- [ ] `pdftotext results.pdf` completes without font CMaps errors and extracts readable text.
- [ ] Long tables repeat their header and external links are clickable.

---

## Phase 8: Correct the Showcase Test Document

### Context & Root Cause
- Several sections of `mdfeatureshowcase/showcase.md` do not actually exercise the feature they describe, so the PDF cannot be used as a complete acceptance fixture.
- Specific content defects found:
  - Section 1: “Heading 5” and “Heading 6” both use `####` and therefore render as H4.
  - Section 3: “Task Lists” uses plain `-` bullets instead of `- [ ]` / `- [x]`.
  - Section 4: “Email Links” is empty.
  - Section 5: all image examples are fenced code; there is no actual rendered image.
  - Section 7: code fences have no language identifiers, so syntax highlighting cannot run; the Python snippet is collapsed onto one line.
  - Section 8: the alignment table row has no colons, so nothing is centered or right-aligned.
  - Section 9: “Using hyphens / asterisks / underscores” has no actual `---`, `***`, or `___` rules.
  - Section 12: footnotes use `[^1]\:` (escaped colon) and no proper GFM definitions, so no footnote section renders.
  - Section 13: definition lists are not supported by the current remark pipeline.
  - Section 15: all three Mermaid subsections are empty; there are no diagram sources.
- The document also claims support for features it does not test (task lists, images, email links, Mermaid, footnotes).

### Deliverables
- [ ] Fix Heading 5/6 to `#####` / `######`.
- [ ] Add real task-list checkboxes and verify they render as checked/unchecked items.
- [ ] Add a working email link (`<mailto:...>` or `[Email](mailto:...)`).
- [ ] Add at least one actual inline image (preferably a local asset) alongside the syntax examples.
- [ ] Add language identifiers to every code fence (`python`, `javascript`, `html`, `sql`, `bash`, `json`, `mermaid`).
- [ ] Restore line breaks in the Python snippet.
- [ ] Add alignment colons to the Section 8 table.
- [ ] Add actual horizontal rules for all three syntaxes in Section 9.
- [ ] Rewrite Section 12 with valid GFM footnote definitions (`[^1]: ...`) and verify the footnote section.
- [ ] Either replace the definition-list example with supported syntax or explicitly label it as unsupported.
- [ ] Add real Mermaid flowcharts, sequence diagrams, and ER diagrams under Section 15.
- [ ] Re-export and confirm every section demonstrates the feature named in its heading.

### Acceptance Check
- [ ] Every numbered section of `showcase.md` produces visible output for the feature it claims to demonstrate.
- [ ] The export contains rendered horizontal rules, task checkboxes, an image, a footnote section, and three Mermaid diagrams.
- [ ] No section is empty and no heading level is mislabeled.

---

## Phase 9: Make the Default “System Sans” Stack Reliable Across Platforms

### Context & Root Cause
- The default Body/Heading font is `system-ui, sans-serif`. On the Linux environment used for this audit, `system-ui` resolved to a monospace font, so the entire default `results.pdf` rendered in monospace.
- The font registry offers bundled Inter, Roboto, and other families, but the default still depends on the host’s font configuration.
- The PDF export also uses the same stack for headings and body, so a bad system mapping affects the whole document.

### Deliverables
- [ ] Change the default Body and Heading stacks to a bundled, predictable family (for example `"Inter", system-ui, sans-serif`) or use a robust sans-serif fallback chain before `sans-serif`.
- [ ] Keep “System Sans” as an explicit option for users who want host-native rendering.
- [ ] Ensure `ensureFontsLoaded` loads the concrete family used by the export and that the image exporter waits for it.
- [ ] Add a visual regression/screenshot test for the default font and heading hierarchy.
- [ ] Document the font behavior and offline fallback in the README.

### Acceptance Check
- [ ] Export `showcase.md` from a fresh profile and confirm body text renders in a proportional sans-serif font on Linux, macOS, and Windows.
- [ ] Confirm headings remain visually distinct from body text and from code.
- [ ] Confirm selecting “System Sans” still works intentionally without affecting the new default.
