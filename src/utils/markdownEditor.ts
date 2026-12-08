export type MarkdownFormatAction =
  | 'bold'
  | 'italic'
  | 'heading'
  | 'codeBlock'
  | 'link'
  | 'table'
  | 'hr'
  | 'pageBreak';

export interface FormatResult {
  nextValue: string;
  selectionStart: number;
  selectionEnd: number;
}

export interface DocumentStats {
  words: number;
  characters: number;
  readingMinutes: number;
  readingTimeLabel: string;
}

const WORDS_PER_MINUTE = 200;

function wrapSelection(
  value: string,
  start: number,
  end: number,
  prefix: string,
  suffix: string,
  placeholder: string
): FormatResult {
  const selected = value.slice(start, end);
  const inner = selected || placeholder;
  const inserted = `${prefix}${inner}${suffix}`;
  const nextValue = value.slice(0, start) + inserted + value.slice(end);
  const innerStart = start + prefix.length;
  return {
    nextValue,
    selectionStart: innerStart,
    selectionEnd: innerStart + inner.length,
  };
}

function insertBlockSnippet(
  value: string,
  start: number,
  end: number,
  snippet: string,
  selectOffset?: { start: number; length: number }
): FormatResult {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const leadingNewlines = before.length === 0 ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const trailingNewlines = after.length === 0 ? '' : after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';

  const nextValue = `${before}${leadingNewlines}${snippet}${trailingNewlines}${after}`;
  const snippetStart = before.length + leadingNewlines.length;

  if (selectOffset) {
    return {
      nextValue,
      selectionStart: snippetStart + selectOffset.start,
      selectionEnd: snippetStart + selectOffset.start + selectOffset.length,
    };
  }

  const cursorPos = snippetStart + snippet.length + trailingNewlines.length;
  return {
    nextValue,
    selectionStart: cursorPos,
    selectionEnd: cursorPos,
  };
}

/**
 * Applies a Markdown formatting action to the given text and selection range.
 */
export function applyMarkdownFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  action: MarkdownFormatAction
): FormatResult {
  const start = Math.max(0, Math.min(selectionStart, value.length));
  const end = Math.max(start, Math.min(selectionEnd, value.length));
  const selected = value.slice(start, end);

  switch (action) {
    case 'bold':
      return wrapSelection(value, start, end, '**', '**', 'bold text');

    case 'italic':
      return wrapSelection(value, start, end, '*', '*', 'italic text');

    case 'heading': {
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const lineEndIndex = value.indexOf('\n', end);
      const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex;
      const currentLine = value.slice(lineStart, lineEnd);

      if (!currentLine.trim()) {
        const placeholder = 'Heading';
        const inserted = `## ${placeholder}`;
        const nextValue = value.slice(0, lineStart) + inserted + value.slice(lineEnd);
        return {
          nextValue,
          selectionStart: lineStart + 3,
          selectionEnd: lineStart + 3 + placeholder.length,
        };
      }

      const headingMatch = currentLine.match(/^(#{1,6})\s+(.*)$/);
      if (headingMatch) {
        const currentLevel = headingMatch[1].length;
        const body = headingMatch[2];
        const nextPrefix = currentLevel < 3 ? `${'#'.repeat(currentLevel + 1)} ` : '';
        const updatedLine = `${nextPrefix}${body}`;
        const nextValue = value.slice(0, lineStart) + updatedLine + value.slice(lineEnd);
        const delta = updatedLine.length - currentLine.length;
        return {
          nextValue,
          selectionStart: Math.max(lineStart, start + delta),
          selectionEnd: Math.max(lineStart, end + delta),
        };
      }

      const updatedLine = `## ${currentLine}`;
      const nextValue = value.slice(0, lineStart) + updatedLine + value.slice(lineEnd);
      return {
        nextValue,
        selectionStart: start + 3,
        selectionEnd: end + 3,
      };
    }

    case 'codeBlock': {
      const codeBody = selected || 'code';
      const snippet = `\`\`\`\n${codeBody}\n\`\`\``;
      return insertBlockSnippet(value, start, end, snippet, {
        start: 4,
        length: codeBody.length,
      });
    }

    case 'link': {
      if (selected && /^https?:\/\/\S+$/i.test(selected.trim())) {
        const label = 'link text';
        const url = selected.trim();
        const inserted = `[${label}](${url})`;
        const nextValue = value.slice(0, start) + inserted + value.slice(end);
        return {
          nextValue,
          selectionStart: start + 1,
          selectionEnd: start + 1 + label.length,
        };
      }

      if (selected) {
        const urlPlaceholder = 'https://example.com';
        const inserted = `[${selected}](${urlPlaceholder})`;
        const nextValue = value.slice(0, start) + inserted + value.slice(end);
        const urlStart = start + selected.length + 3;
        return {
          nextValue,
          selectionStart: urlStart,
          selectionEnd: urlStart + urlPlaceholder.length,
        };
      }

      const label = 'link text';
      const inserted = `[${label}](https://example.com)`;
      const nextValue = value.slice(0, start) + inserted + value.slice(end);
      return {
        nextValue,
        selectionStart: start + 1,
        selectionEnd: start + 1 + label.length,
      };
    }

    case 'table': {
      const snippet = [
        '| Column 1 | Column 2 |',
        '| --- | --- |',
        '| Value 1 | Value 2 |',
      ].join('\n');
      return insertBlockSnippet(value, start, end, snippet, {
        start: 2,
        length: 'Column 1'.length,
      });
    }

    case 'hr':
      return insertBlockSnippet(value, start, end, '---');

    case 'pageBreak':
      return insertBlockSnippet(value, start, end, '<!-- pagebreak -->');
  }
}

/**
 * Computes word count, character count, and estimated reading time for editor content.
 */
export function computeDocumentStats(content: string): DocumentStats {
  const characters = content.length;
  const trimmed = content.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;

  if (words === 0) {
    return {
      words: 0,
      characters,
      readingMinutes: 0,
      readingTimeLabel: '0 min read',
    };
  }

  const readingMinutes = Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
  const readingTimeLabel =
    words < WORDS_PER_MINUTE ? '< 1 min read' : `${readingMinutes} min read`;

  return {
    words,
    characters,
    readingMinutes,
    readingTimeLabel,
  };
}
