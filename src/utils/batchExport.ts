import type { BatchItemUpdate, MarkdownFile, PdfSettings } from '../types';
import { inferFileBaseName, sanitizeFileBaseName } from './inferFileName';
import { renderDocumentToHtml } from '../hooks/useMarkdown';

export type PdfBlobExporter = (
  htmlContent: string,
  fileName: string,
  settings: PdfSettings,
  onProgress?: (percent: number) => void
) => Promise<Blob>;

export interface BatchExportCallbacks {
  onItemUpdate?: (index: number, update: BatchItemUpdate) => void;
  onProgress?: (completed: number, total: number, currentPercent: number) => void;
}

export interface BatchExportSuccess {
  fileName: string;
  blob: Blob;
}

export interface BatchExportFailure {
  fileName: string;
  error: string;
}

export interface BatchExportResult {
  zipBlob: Blob | null;
  zipFileName: string;
  succeeded: BatchExportSuccess[];
  failed: BatchExportFailure[];
}

function splitExtension(fileName: string): { base: string; extension: string } {
  const match = fileName.match(/^(.*?)(\.[^.]+)$/);
  if (!match) return { base: fileName, extension: '' };
  return { base: match[1], extension: match[2] };
}

/**
 * Ensures PDF names are unique within a batch, case-insensitively. Duplicates
 * receive a ` (2)`, ` (3)`, ... suffix before the `.pdf` extension.
 */
export function ensureUniquePdfFileName(
  desiredName: string,
  usedNames: ReadonlySet<string>
): string {
  const { base, extension } = splitExtension(desiredName);
  const safeBase = base || 'document';
  const safeExtension = extension || '.pdf';
  let candidate = `${safeBase}${safeExtension}`;
  let counter = 2;

  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${safeBase} (${counter})${safeExtension}`;
    counter += 1;
  }

  return candidate;
}

/**
 * Derives a safe PDF filename from a document, preferring the uploaded filename
 * but falling back to an inferred heading when the file has an empty name.
 */
export function getBatchPdfFileName(file: MarkdownFile): string {
  const withoutExtension = file.name.replace(/\.(md|markdown|html|htm)$/i, '');
  const base = sanitizeFileBaseName(
    withoutExtension || inferFileBaseName(file.content, file.type),
    'document'
  );
  return `${base}.pdf`;
}

function getZipFileName(): string {
  const now = new Date();
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  const time = [
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
  ].join('');
  return `docsculptor-batch-${date}-${time}.zip`;
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Unknown export error';
}

/**
 * Renders and exports every queued file to PDF blobs, isolating failures so a
 * single malformed document never aborts the batch. Successful PDFs are
 * packaged into a single `.zip` archive.
 */
export async function runBatchPdfExport(
  files: MarkdownFile[],
  settings: PdfSettings,
  exportPdfBlob: PdfBlobExporter,
  callbacks: BatchExportCallbacks = {}
): Promise<BatchExportResult> {
  if (files.length === 0) {
    return {
      zipBlob: null,
      zipFileName: getZipFileName(),
      succeeded: [],
      failed: [],
    };
  }

  const succeeded: BatchExportSuccess[] = [];
  const failed: BatchExportFailure[] = [];
  const usedNames = new Set<string>();

  for (let index = 0; index < files.length; index++) {
    const file = files[index];
    const desiredName = getBatchPdfFileName(file);
    const fileName = ensureUniquePdfFileName(desiredName, usedNames);

    callbacks.onItemUpdate?.(index, { status: 'processing', progress: 0 });

    try {
      const html = await renderDocumentToHtml(file.content, file.type, settings);
      if (!html.trim()) {
        throw new Error('Document produced no content');
      }

      const blob = await exportPdfBlob(
        html,
        fileName.replace(/\.pdf$/i, ''),
        settings,
        (percent) => {
          callbacks.onItemUpdate?.(index, {
            status: 'processing',
            progress: Math.max(0, Math.min(100, Math.round(percent))),
          });
          callbacks.onProgress?.(index, files.length, percent);
        }
      );

      usedNames.add(fileName.toLowerCase());
      succeeded.push({ fileName, blob });
      callbacks.onItemUpdate?.(index, { status: 'done', progress: 100 });
    } catch (error) {
      console.error(`Batch export failed for ${file.name}:`, error);
      failed.push({ fileName: file.name, error: toErrorMessage(error) });
      callbacks.onItemUpdate?.(index, {
        status: 'error',
        error: toErrorMessage(error),
      });
    }

    callbacks.onProgress?.(index + 1, files.length, 0);
  }

  let zipBlob: Blob | null = null;
  if (succeeded.length > 0) {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    succeeded.forEach(({ fileName, blob }) => {
      zip.file(fileName, blob);
    });
    zipBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
  }

  return {
    zipBlob,
    zipFileName: getZipFileName(),
    succeeded,
    failed,
  };
}
