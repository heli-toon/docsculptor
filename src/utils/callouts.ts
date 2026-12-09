import { CALLOUT_STYLES, type CalloutType } from '../constants/callouts';

interface MdastNode {
  type: string;
  value?: string;
  children?: MdastNode[];
  data?: {
    hProperties?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

const CALLOUT_MARKER_REGEX =
  /^[ \t]*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*([^\n]*?)[ \t]*(?:\n|$)/i;

const CALLOUT_TYPE_SET = new Set<string>(Object.keys(CALLOUT_STYLES));

function makeCalloutTitle(title: string): MdastNode {
  return {
    type: 'paragraph',
    data: {
      hProperties: {
        className: ['docsculptor-callout-title'],
      },
    },
    children: [{ type: 'text', value: title }],
  };
}

function applyCallout(blockquote: MdastNode, type: CalloutType, title: string): void {
  blockquote.data = {
    ...(blockquote.data ?? {}),
    hProperties: {
      ...(blockquote.data?.hProperties ?? {}),
      className: ['docsculptor-callout', `docsculptor-callout-${type}`],
      role: 'note',
    },
  };

  blockquote.children = [makeCalloutTitle(title), ...(blockquote.children ?? [])];
}

function transformBlockquote(blockquote: MdastNode): MdastNode {
  const children = blockquote.children;
  if (!Array.isArray(children) || children.length === 0) return blockquote;

  const firstChild = children[0];
  if (firstChild.type !== 'paragraph' || !Array.isArray(firstChild.children)) {
    return blockquote;
  }

  const firstText = firstChild.children[0];
  if (firstText?.type !== 'text' || typeof firstText.value !== 'string') {
    return blockquote;
  }

  const match = firstText.value.match(CALLOUT_MARKER_REGEX);
  if (!match) return blockquote;

  const type = match[1].toLowerCase();
  if (!CALLOUT_TYPE_SET.has(type)) return blockquote;

  const customTitle = match[2].trim();
  const title = customTitle || CALLOUT_STYLES[type as CalloutType].label;
  const remainder = firstText.value.slice(match[0].length);

  if (remainder.trim().length > 0) {
    firstText.value = remainder;
  } else {
    firstChild.children.shift();
  }

  // remark-breaks emits a dedicated `break` node for the line after the marker.
  if (firstChild.children[0]?.type === 'break') {
    firstChild.children.shift();
  }

  if (firstChild.children.length === 0) {
    children.shift();
  }

  applyCallout(blockquote, type as CalloutType, title);
  return blockquote;
}

function transformChildren(children: MdastNode[]): void {
  for (const child of children) {
    if (child.type === 'blockquote') {
      transformBlockquote(child);
    }

    if (Array.isArray(child.children)) {
      transformChildren(child.children);
    }
  }
}

/**
 * Remark plugin that turns GitHub-style alert blockquotes into semantic
 * callouts:
 *
 *   > [!WARNING]
 *   > Be careful.
 *
 * The resulting HTML keeps a real title paragraph (rather than a CSS
 * pseudo-element) so image and text PDF exporters can style it reliably.
 */
export function remarkCallouts() {
  return (tree: MdastNode) => {
    if (Array.isArray(tree.children)) {
      transformChildren(tree.children);
    }
  };
}
