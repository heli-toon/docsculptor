/**
 * ChatGPT and Pandoc emit LaTeX math with `\(...\)` for inline math and
 * `\[...\]` for display math, while remark-math only understands `$...$` and
 * `$$...$$`. This module rewrites the Pandoc delimiters before the Markdown is
 * handed to remark, while leaving fenced code, inline code spans, and existing
 * dollar-delimited math untouched.
 *
 * Markdown sources often escape the delimiters as `\\(` / `\\[` and escape
 * parts of the LaTeX payload (`\_`, `\\,`, `\\\` row separators). Math is
 * extracted before Markdown parsing, so those escapes are normalized here
 * without corrupting valid LaTeX commands such as `\frac`, `\,`, or `\\`.
 */

const FENCE_OPEN_PATTERN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE_PATTERN = /^ {0,3}(`{3,}|~{3,})\s*$/;

const countRun = (text: string, start: number, char: string): number => {
  let length = 0;
  while (text[start + length] === char) length += 1;
  return length;
};

const findClosingBackticks = (text: string, from: number, length: number): number => {
  let index = from;
  while (index < text.length) {
    if (text[index] !== '`') {
      index += 1;
      continue;
    }
    const run = countRun(text, index, '`');
    if (run === length) return index;
    index += run;
  }
  return -1;
};

const findUnescapedDollar = (text: string, from: number): number => {
  let index = from;
  while (index < text.length) {
    if (text[index] === '\\') {
      index += 2;
      continue;
    }
    if (text[index] === '$') {
      // Don't treat the second half of a `$$` pair as a single-dollar close.
      if (text[index + 1] === '$') {
        index += 2;
        continue;
      }
      return index;
    }
    // Inline math cannot cross a blank line.
    if (text[index] === '\n' && text[index + 1] === '\n') return -1;
    index += 1;
  }
  return -1;
};

type DelimiterMatch = {
  start: number;
  end: number;
};

const findClosingMathDelimiter = (
  text: string,
  from: number,
  closeChar: ')' | ']'
): DelimiterMatch | null => {
  let index = from;
  while (index < text.length) {
    if (text[index] !== '\\') {
      index += 1;
      continue;
    }
    const run = countRun(text, index, '\\');
    const next = text[index + run];
    if ((run === 1 || run === 2) && next === closeChar) {
      return { start: index, end: index + run + 1 };
    }
    index += run;
  }
  return null;
};

/**
 * Normalizes Markdown-escaped LaTeX inside the delimiter payload without
 * disturbing real LaTeX syntax.
 */
export const normalizeLatexPayload = (payload: string): string => {
  let output = '';
  let index = 0;

  while (index < payload.length) {
    if (payload[index] !== '\\') {
      output += payload[index];
      index += 1;
      continue;
    }

    const run = countRun(payload, index, '\\');
    const nextIndex = index + run;
    const next = payload[nextIndex];

    if (next === undefined) {
      output += '\\'.repeat(run);
      break;
    }

    if (run === 1 && (next === '_' || next === '*')) {
      // `\_` is a Markdown-escaped underscore (often a subscript); in LaTeX
      // `\_` would render a literal underscore instead of a subscript.
      output += next;
      index = nextIndex + 1;
      continue;
    }

    if ((next === ',' || next === ';' || next === ':' || next === '!') && run <= 2) {
      // Preserve LaTeX spacing commands (`\,`, `\;`, ...) and collapse a
      // Markdown-escaped `\\,` back to `\,`.
      output += `\\${next}`;
      index = nextIndex + 1;
      continue;
    }

    if (next === ' ' || next === '\t' || next === '\n') {
      // `\\` followed by whitespace is a LaTeX matrix/line-break command.
      // A three-backslash run is the Markdown-escaped form of that command.
      output += run === 3 ? `\\\\${next}` : `${'\\'.repeat(run)}${next}`;
      index = nextIndex + 1;
      continue;
    }

    output += `${'\\'.repeat(run)}${next}`;
    index = nextIndex + 1;
  }

  return output;
};

const normalizeInlineMath = (text: string): string => {
  let output = '';
  let index = 0;

  while (index < text.length) {
    const char = text[index];

    // Skip inline code spans verbatim.
    if (char === '`') {
      const run = countRun(text, index, '`');
      const close = findClosingBackticks(text, index + run, run);
      if (close !== -1) {
        output += text.slice(index, close + run);
        index = close + run;
      } else {
        output += text.slice(index, index + run);
        index += run;
      }
      continue;
    }

    // Leave existing `$...$` / `$$...$$` math untouched so it is not converted
    // twice or partially rewritten.
    if (char === '$') {
      const run = countRun(text, index, '$');
      if (run === 1) {
        const close = findUnescapedDollar(text, index + 1);
        if (close !== -1) {
          output += text.slice(index, close + 1);
          index = close + 1;
          continue;
        }
      } else if (run >= 2) {
        const close = text.indexOf('$'.repeat(run), index + run);
        if (close !== -1) {
          output += text.slice(index, close + run);
          index = close + run;
          continue;
        }
      }
      output += text.slice(index, index + run);
      index += run;
      continue;
    }

    if (char === '\\') {
      const run = countRun(text, index, '\\');
      const next = text[index + run];

      // Match both raw `\(` / `\[` and Markdown-escaped `\\(` / `\\[`.
      if ((run === 1 || run === 2) && (next === '(' || next === '[')) {
        const isDisplay = next === '[';
        const closeChar = isDisplay ? ']' : ')';
        const close = findClosingMathDelimiter(text, index + run + 1, closeChar);

        if (close) {
          const rawPayload = text.slice(index + run + 1, close.start);
          const payload = normalizeLatexPayload(rawPayload).trim();
          if (isDisplay) {
            output += `\n\n$$\n${payload}\n$$\n\n`;
          } else {
            output += `$${payload}$`;
          }
          index = close.end;
          continue;
        }
      }

      // Preserve escaped punctuation (e.g. `\$` or ``\` ``) so the scanner
      // doesn't later mistake it for a math or code delimiter.
      if (run === 1 && next && /[\\`$()[\]{}*_]/.test(next)) {
        output += text.slice(index, index + run + 1);
        index += run + 1;
        continue;
      }

      output += text.slice(index, index + run);
      index += run;
      continue;
    }

    output += char;
    index += 1;
  }

  return output;
};

/**
 * Rewrites Pandoc/ChatGPT `\(...\)` and `\[...\]` delimiters into remark-math
 * `$...$` and `$$...$$` delimiters.
 */
export const normalizeMathDelimiters = (markdown: string): string => {
  if (!markdown) return markdown;

  const output: string[] = [];
  let textChunk = '';
  let inFence = false;
  let fenceChar = '';
  let fenceLength = 0;

  const flushText = () => {
    if (!textChunk) return;
    output.push(normalizeInlineMath(textChunk));
    textChunk = '';
  };

  const lines = markdown.split('\n');
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    const lineWithNewline = lineIndex < lines.length - 1 ? `${line}\n` : line;

    if (inFence) {
      output.push(lineWithNewline);
      const closeMatch = line.match(FENCE_CLOSE_PATTERN);
      if (
        closeMatch &&
        closeMatch[1][0] === fenceChar &&
        closeMatch[1].length >= fenceLength
      ) {
        inFence = false;
      }
      continue;
    }

    const openMatch = line.match(FENCE_OPEN_PATTERN);
    if (
      openMatch &&
      !(openMatch[1][0] === '`' && openMatch[2].includes('`'))
    ) {
      flushText();
      output.push(lineWithNewline);
      inFence = true;
      fenceChar = openMatch[1][0];
      fenceLength = openMatch[1].length;
      continue;
    }

    textChunk += lineWithNewline;
  }

  flushText();
  return output.join('');
};
