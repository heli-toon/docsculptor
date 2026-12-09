export const MERMAID_CODE_SELECTOR = 'pre > code.language-mermaid';

export interface MermaidRenderOptions {
  dark: boolean;
  fontFamily?: string;
}

type MermaidApi = typeof import('mermaid').default;

let mermaidLoader: Promise<MermaidApi> | null = null;
let renderSequence = 0;

/**
 * Lazily loads Mermaid so the initial application bundle stays small.
 */
export function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidLoader) {
    mermaidLoader = import('mermaid').then((module) => module.default);
  }
  return mermaidLoader;
}

export function hasMermaidBlocks(html: string): boolean {
  return html.includes('language-mermaid');
}

function createErrorFallback(source: string): HTMLElement {
  const fallback = document.createElement('div');
  fallback.className = 'docsculptor-mermaid docsculptor-mermaid-error';
  fallback.setAttribute('role', 'note');

  const label = document.createElement('p');
  label.className = 'docsculptor-mermaid-error-label';
  label.textContent = 'Mermaid diagram could not be rendered';

  const pre = document.createElement('pre');
  const code = document.createElement('code');
  code.textContent = source;
  pre.appendChild(code);

  fallback.append(label, pre);
  return fallback;
}

/**
 * Replaces ` ```mermaid ` fenced code blocks in `root` with rendered SVGs.
 * Each block is isolated so a single invalid diagram cannot abort the rest.
 */
export async function renderMermaidInElement(
  root: ParentNode,
  options: MermaidRenderOptions
): Promise<void> {
  const blocks = Array.from(root.querySelectorAll<HTMLElement>(MERMAID_CODE_SELECTOR));
  if (blocks.length === 0) return;

  const mermaid = await loadMermaid();

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
    theme: options.dark ? 'dark' : 'default',
    fontFamily: options.fontFamily,
  });

  for (const code of blocks) {
    const pre = code.closest('pre');
    if (!pre) continue;

    const source = code.textContent ?? '';
    const container = document.createElement('div');
    container.className = 'docsculptor-mermaid';
    container.setAttribute('role', 'img');

    try {
      const id = `docsculptor-mermaid-${Date.now()}-${renderSequence++}`;
      const { svg } = await mermaid.render(id, source);
      container.innerHTML = svg;
      pre.replaceWith(container);
    } catch {
      pre.replaceWith(createErrorFallback(source));
    }
  }
}

/**
 * Renders Mermaid blocks inside a detached HTML string, returning updated HTML.
 * Preview and image PDF export both use this so diagrams match the current theme.
 */
export async function renderMermaidInHtml(
  html: string,
  options: MermaidRenderOptions
): Promise<string> {
  if (!hasMermaidBlocks(html)) return html;

  const container = document.createElement('div');
  container.innerHTML = html;
  await renderMermaidInElement(container, options);
  return container.innerHTML;
}
