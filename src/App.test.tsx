import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import App from './App';
import {
  DRAFT_STORAGE_KEY,
  loadDraft,
  loadRecentDocuments,
  saveRecentDocument,
} from './utils/documentStorage';

vi.mock('./hooks/usePdfExport', () => ({
  usePdfExport: () => ({
    exportToPdf: vi.fn(),
    isExporting: false,
    exportProgress: 0,
  }),
}));

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

describe('App Phase 7 Live Studio workflows', () => {
  it('restores saved draft into editor and preview on startup', async () => {
    window.localStorage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({
        name: 'saved-notes.md',
        content: '# Restored Title\n\nSaved body.',
        type: 'markdown',
        size: 30,
        lastModified: Date.now(),
      })
    );

    render(<App />);

    const editor = screen.getByLabelText('Document editor') as HTMLTextAreaElement;
    expect(editor.value).toBe('# Restored Title\n\nSaved body.');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Restored Title' })).toBeInTheDocument();
    });
  });

  it('synchronizes uploaded file into editor and updates preview live on edit', async () => {
    render(<App />);

    const fileInput = screen.getByTitle('File Upload') as HTMLInputElement;
    const file = new File(['# Original Heading\n\nHello'], 'guide.md', {
      type: 'text/markdown',
    });

    fireEvent.change(fileInput, { target: { files: [file] } });

    const editor = screen.getByLabelText('Document editor') as HTMLTextAreaElement;
    await waitFor(() => {
      expect(editor.value).toBe('# Original Heading\n\nHello');
      expect(screen.getByRole('heading', { level: 1, name: 'Original Heading' })).toBeInTheDocument();
    });

    fireEvent.change(editor, { target: { value: '# Updated Heading\n\nHello' } });

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Updated Heading' })).toBeInTheDocument();
    });

    // Uploaded filename should remain preserved across edits
    expect(screen.getAllByText('guide.md').length).toBeGreaterThanOrEqual(1);

    // Auto-save persists updated content to draft and recent history
    await waitFor(() => {
      expect(loadDraft()?.content).toBe('# Updated Heading\n\nHello');
      expect(loadRecentDocuments()[0]?.name).toBe('guide.md');
    }, { timeout: 2000 });
  });

  it('restores a previous document from Recent Documents switcher', async () => {
    saveRecentDocument({
      name: 'old-spec.md',
      content: '# Old Specification\n\nDetails.',
      type: 'markdown',
      size: 32,
      lastModified: Date.now(),
    });

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Recent Documents' }));
    fireEvent.click(screen.getByText('old-spec.md'));

    const editor = screen.getByLabelText('Document editor') as HTMLTextAreaElement;
    expect(editor.value).toBe('# Old Specification\n\nDetails.');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Old Specification' })).toBeInTheDocument();
    });
  });

  it('preserves manual Ctrl+S draft save toast feedback', async () => {
    render(<App />);

    const editor = screen.getByLabelText('Document editor') as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: '# Quick Draft\n\nNotes' } });

    fireEvent.keyDown(document, { key: 's', ctrlKey: true });

    await waitFor(() => {
      expect(screen.getByText('Draft saved locally')).toBeInTheDocument();
    });
    expect(loadDraft()?.content).toBe('# Quick Draft\n\nNotes');
  });

  it('applies Academic Paper preset across Preview and renders <!-- pagebreak --> markers', async () => {
    const { container } = render(<App />);

    const editor = screen.getByLabelText('Document editor') as HTMLTextAreaElement;
    fireEvent.change(editor, {
      target: {
        value: '# Chapter 1\n\nIntro text.\n\n<!-- pagebreak -->\n\n# Chapter 2\n\nNext page.',
      },
    });

    await waitFor(() => {
      expect(screen.getByRole('separator', { name: 'Page break' })).toBeInTheDocument();
    });

    // Open Settings and apply Academic Paper preset
    fireEvent.click(screen.getByTitle('Export Settings'));
    fireEvent.click(screen.getByRole('button', { name: /Academic Paper/i }));

    await waitFor(() => {
      const styleTag = container.querySelector('.preview-content')?.parentElement?.querySelector('style')
        ?? container.querySelector('style');
      expect(styleTag?.textContent).toContain('font-family: "Times New Roman", Times, serif;');
      expect(styleTag?.textContent).toContain('font-family: "Merriweather", Georgia, serif;');
      expect(styleTag?.textContent).toContain('font-size: 12px;');
    });
  });
});
