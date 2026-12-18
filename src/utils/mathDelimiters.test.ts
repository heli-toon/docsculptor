import { describe, expect, it } from 'vitest';
import { normalizeLatexPayload, normalizeMathDelimiters } from './mathDelimiters';

describe('normalizeMathDelimiters', () => {
  it('converts raw and Markdown-escaped inline math to dollar delimiters', () => {
    expect(normalizeMathDelimiters('The identity is \\(a^2 + b^2 = c^2\\).')).toBe(
      'The identity is $a^2 + b^2 = c^2$.'
    );
    expect(normalizeMathDelimiters('The identity is \\\\(a^2 + b^2 = c^2\\\\).')).toBe(
      'The identity is $a^2 + b^2 = c^2$.'
    );
  });

  it('converts raw and Markdown-escaped display math into block math', () => {
    expect(normalizeMathDelimiters('Before\n\n\\[ x = \\frac{1}{2} \\]\n\nAfter')).toBe(
      'Before\n\n\n\n$$\nx = \\frac{1}{2}\n$$\n\n\n\nAfter'
    );
    expect(normalizeMathDelimiters('Before\n\n\\\\[ x = \\frac{1}{2} \\\\]\n\nAfter')).toBe(
      'Before\n\n\n\n$$\nx = \\frac{1}{2}\n$$\n\n\n\nAfter'
    );
  });

  it('normalizes escaped underscores and LaTeX spacing/row separators without corrupting commands', () => {
    expect(normalizeLatexPayload('\\sum\\_{i=1}^{n} i = \\frac{n(n+1)}{2}')).toBe(
      '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}'
    );
    expect(normalizeLatexPayload('f(x)\\\\,dx = F(b)-F(a)')).toBe('f(x)\\,dx = F(b)-F(a)');
    expect(normalizeLatexPayload('f(x)\\,dx')).toBe('f(x)\\,dx');
    expect(normalizeLatexPayload('\\sqrt{b^2 - 4ac} \\* x')).toBe('\\sqrt{b^2 - 4ac} * x');
    expect(
      normalizeLatexPayload('\\begin{bmatrix} 1 & 2 \\\\\\ 3 & 4 \\end{bmatrix}')
    ).toBe('\\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix}');
    expect(
      normalizeLatexPayload('\\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix}')
    ).toBe('\\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix}');
  });

  it('converts the showcase quadratic, summation, matrix, and integral expressions', () => {
    const source = [
      'Quadratic: \\\\(x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\\\\).',
      '',
      '\\\\[ \\sum\\_{i=1}^{n} i = \\frac{n(n+1)}{2} \\\\]',
      '',
      '\\\\[ A = \\begin{bmatrix} 1 & 2 & 3 \\\\\\ 4 & 5 & 6 \\\\\\ 7 & 8 & 9 \\end{bmatrix} \\\\]',
      '',
      '\\\\[ \\int_a^b f(x)\\\\,dx = F(b)-F(a) \\\\]',
    ].join('\n');

    const normalized = normalizeMathDelimiters(source);

    expect(normalized).toContain('$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$.');
    expect(normalized).toContain('$$\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}\n$$');
    expect(normalized).toContain(
      '\\begin{bmatrix} 1 & 2 & 3 \\\\ 4 & 5 & 6 \\\\ 7 & 8 & 9 \\end{bmatrix}'
    );
    expect(normalized).toContain('$$\n\\int_a^b f(x)\\,dx = F(b)-F(a)\n$$');
  });

  it('skips fenced code blocks, inline code spans, and existing dollar math', () => {
    const source = [
      '```markdown',
      'Inline \\(x^2\\) and display \\[y^2\\]',
      '```',
      '',
      '~~~',
      '\\(z^2\\)',
      '~~~',
      '',
      'Inline code `\\(not math\\)` stays literal.',
      '',
      'Existing $a \\(b\\) c$ and $$d \\[e\\] f$$ stay untouched.',
      '',
      'Real \\(g^2\\) converts.',
    ].join('\n');

    const normalized = normalizeMathDelimiters(source);

    expect(normalized).toContain('Inline \\(x^2\\) and display \\[y^2\\]');
    expect(normalized).toContain('\\(z^2\\)');
    expect(normalized).toContain('`\\(not math\\)`');
    expect(normalized).toContain('$a \\(b\\) c$');
    expect(normalized).toContain('$$d \\[e\\] f$$');
    expect(normalized).toContain('Real $g^2$ converts.');
  });

  it('leaves unmatched delimiters and ordinary escaped Markdown punctuation alone', () => {
    expect(normalizeMathDelimiters('No closing \\(x + y')).toBe('No closing \\(x + y');
    expect(normalizeMathDelimiters('\\*This text is not italicized.\\*')).toBe(
      '\\*This text is not italicized.\\*'
    );
  });
});
