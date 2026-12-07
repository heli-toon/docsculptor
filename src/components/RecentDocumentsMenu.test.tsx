import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RecentDocumentsMenu } from './RecentDocumentsMenu';
import type { RecentDocument } from '../types';

const sampleDocs: RecentDocument[] = [
  {
    id: 'doc-1',
    name: 'architecture.md',
    content: '# Architecture',
    type: 'markdown',
    size: 2048,
    lastModified: Date.now() - 60_000,
    savedAt: Date.now() - 60_000,
  },
  {
    id: 'doc-2',
    name: 'summary.html',
    content: '<h1>Summary</h1>',
    type: 'html',
    size: 1024,
    lastModified: Date.now() - 120_000,
    savedAt: Date.now() - 120_000,
  },
];

describe('RecentDocumentsMenu component', () => {
  it('renders count badge, restores, removes, and clears recent documents', () => {
    const onRestore = vi.fn();
    const onRemove = vi.fn();
    const onClearAll = vi.fn();

    render(
      <RecentDocumentsMenu
        documents={sampleDocs}
        activeDocumentId="doc-1"
        onRestore={onRestore}
        onRemove={onRemove}
        onClearAll={onClearAll}
      />
    );

    const trigger = screen.getByRole('button', { name: 'Recent Documents' });
    expect(trigger).toHaveTextContent('2');

    fireEvent.click(trigger);
    expect(screen.getByText('architecture.md')).toBeInTheDocument();
    expect(screen.getByText('summary.html')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove summary.html from recent documents' }));
    expect(onRemove).toHaveBeenCalledWith('doc-2');

    fireEvent.click(screen.getByText('architecture.md'));
    expect(onRestore).toHaveBeenCalledWith(sampleDocs[0]);
    expect(screen.queryByRole('region', { name: 'Recent Documents' })).not.toBeInTheDocument();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it('shows empty state when there are no recent documents', () => {
    render(
      <RecentDocumentsMenu
        documents={[]}
        onRestore={vi.fn()}
        onRemove={vi.fn()}
        onClearAll={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Recent Documents' }));
    expect(screen.getByText('No recent documents')).toBeInTheDocument();
  });
});
