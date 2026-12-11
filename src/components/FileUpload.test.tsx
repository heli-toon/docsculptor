import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FileUpload } from './FileUpload';
import type { BatchExportHandlers, BatchExportOutcome } from './FileUpload';
import type { BatchQueueEntry, MarkdownFile } from '../types';

const makeMarkdownFile = (name: string, content: string): File =>
  new File([content], name, { type: 'text/markdown' });

function getQueueRows(): HTMLElement[] {
  return within(screen.getByTestId('batch-queue')).getAllByRole('listitem');
}

describe('FileUpload batch queue', () => {
  it('accepts multiple files, previews the first, and supports reorder/remove', async () => {
    const onFileSelect = vi.fn<(file: MarkdownFile) => void>();

    render(
      <FileUpload
        onFileSelect={onFileSelect}
        currentFile={null}
      />
    );

    fireEvent.change(screen.getByTitle('File Upload'), {
      target: {
        files: [
          makeMarkdownFile('alpha.md', '# Alpha'),
          makeMarkdownFile('beta.md', '# Beta'),
        ],
      },
    });

    await waitFor(() => {
      expect(screen.getByTestId('batch-queue')).toBeInTheDocument();
    });

    expect(getQueueRows()).toHaveLength(2);
    expect(getQueueRows()[0]).toHaveTextContent('alpha.md');
    expect(getQueueRows()[1]).toHaveTextContent('beta.md');
    expect(onFileSelect).toHaveBeenCalledWith(expect.objectContaining({ name: 'alpha.md' }));

    fireEvent.click(screen.getByRole('button', { name: 'Move alpha.md down' }));

    await waitFor(() => {
      expect(getQueueRows()[0]).toHaveTextContent('beta.md');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Preview beta.md' }));
    expect(onFileSelect).toHaveBeenCalledWith(expect.objectContaining({ name: 'beta.md' }));

    fireEvent.click(screen.getByRole('button', { name: 'Remove alpha.md' }));

    await waitFor(() => {
      expect(getQueueRows()).toHaveLength(1);
      expect(getQueueRows()[0]).toHaveTextContent('beta.md');
    });
  });

  it('runs a batch export with per-item progress and reports completion', async () => {
    const onFileSelect = vi.fn();
    const onBatchExport = vi.fn(
      async (
        entries: BatchQueueEntry[],
        handlers: BatchExportHandlers
      ): Promise<BatchExportOutcome> => {
        entries.forEach((entry) => {
          handlers.onItemUpdate(entry.id, { status: 'processing', progress: 50 });
          handlers.onItemUpdate(entry.id, { status: 'done', progress: 100 });
        });
        handlers.onProgress(entries.length, entries.length, 0);
        return { succeeded: entries.length, failed: 0 };
      }
    );

    render(
      <FileUpload
        onFileSelect={onFileSelect}
        currentFile={null}
        onBatchExport={onBatchExport}
      />
    );

    fireEvent.change(screen.getByTitle('File Upload'), {
      target: {
        files: [
          makeMarkdownFile('one.md', '# One'),
          makeMarkdownFile('two.html', '<h1>Two</h1>'),
        ],
      },
    });

    await waitFor(() => {
      expect(screen.getByTestId('batch-queue')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Batch Export PDFs' }));

    await waitFor(() => {
      expect(onBatchExport).toHaveBeenCalledTimes(1);
    });

    const [entries] = onBatchExport.mock.calls[0];
    expect(entries.map((entry) => entry.file.name)).toEqual(['one.md', 'two.html']);

    await waitFor(() => {
      expect(screen.getByRole('progressbar', { name: 'Batch export progress' })).toHaveAttribute(
        'aria-valuenow',
        '100'
      );
    });
  });

  it('reports invalid files without adding them to the queue', async () => {
    render(<FileUpload onFileSelect={vi.fn()} currentFile={null} />);

    fireEvent.change(screen.getByTitle('File Upload'), {
      target: {
        files: [new File(['hello'], 'notes.txt', { type: 'text/plain' })],
      },
    });

    await waitFor(() => {
      expect(screen.getByText(/Please select a Markdown/i)).toBeInTheDocument();
    });
    expect(screen.queryByTestId('batch-queue')).not.toBeInTheDocument();
  });
});
