import { useState, useCallback, useRef } from 'react';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkEmoji from 'remark-emoji';
import remarkMath from 'remark-math';
import remarkBreaks from 'remark-breaks';
import remarkToc from 'remark-toc';
import remarkRehype from 'remark-rehype';
import rehypeKatex from 'rehype-katex';
import rehypeSlug from 'rehype-slug';
import rehypeRaw from 'rehype-raw';
import rehypeStringify from 'rehype-stringify';
import rehypeHighlight from 'rehype-highlight';
import { VFile } from 'vfile';
import type { PdfSettings } from '../types';
import { remarkPageBreak, replaceHtmlPageBreaks } from '../utils/pageBreak';
import { remarkCallouts } from '../utils/callouts';
import { normalizeMathDelimiters } from '../utils/mathDelimiters';
import { sanitizeHtml } from '../utils/sanitizeHtml';

export async function renderDocumentToHtml(
  content: string,
  type: 'markdown' | 'html',
  settings?: PdfSettings
): Promise<string> {
  if (!content.trim()) {
    return '';
  }

  if (type === 'html') {
    return sanitizeHtml(replaceHtmlPageBreaks(content));
  }

  let markdownContent = content;
  if (settings?.includeTableOfContents) {
    const tocTitle = settings.tocTitle || 'Table of Contents';
    // Ensure there's a TOC heading for remark-toc to hook into
    if (!content.toLowerCase().includes(`## ${tocTitle.toLowerCase()}`)) {
      markdownContent = `## ${tocTitle}\n\n${content}`;
    }
  }

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkBreaks)
    .use(remarkPageBreak)
    .use(remarkCallouts)
    .use(remarkEmoji)
    .use(remarkMath)
    .use(remarkToc, { heading: settings?.tocTitle || 'Table of Contents', tight: true })
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeSlug)
    .use(rehypeKatex)
    .use(rehypeHighlight)
    .use(rehypeStringify);

  const file = new VFile(normalizeMathDelimiters(markdownContent));
  const result = await processor.process(file);
  return sanitizeHtml(result.toString());
}

export const useMarkdown = () => {
  const [processedHtml, setProcessedHtml] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const requestIdRef = useRef(0);

  const processMarkdown = useCallback(async (content: string, type: 'markdown' | 'html', settings?: PdfSettings) => {
    const requestId = ++requestIdRef.current;
    setIsProcessing(true);

    try {
      const html = await renderDocumentToHtml(content, type, settings);
      if (requestId === requestIdRef.current) {
        setProcessedHtml(html);
      }
    } catch (error) {
      console.error('Error processing markdown:', error);
      if (requestId === requestIdRef.current) {
        setProcessedHtml('<p class="text-red-500">Error processing content</p>');
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsProcessing(false);
      }
    }
  }, []);

  const clearProcessedHtml = useCallback(() => {
    requestIdRef.current++;
    setIsProcessing(false);
    setProcessedHtml('');
  }, []);

  return {
    processedHtml,
    isProcessing,
    processMarkdown,
    clearProcessedHtml
  };
};