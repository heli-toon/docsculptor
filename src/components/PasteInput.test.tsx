import { fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { LIVE_PREVIEW_DEBOUNCE_MS, PasteInput } from './PasteInput';

describe('PasteInput component', () => {
  it('debounces Live Preview updates when enabled and skips auto-preview when disabled', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const onPreview = vi.fn();

    const { rerender } = render(
      <PasteInput
        content=""
        type="markdown"
        onChange={onChange}
        onPreview={onPreview}
        onClear={vi.fn()}
        livePreview={true}
        onLivePreviewChange={vi.fn()}
      />
    );

    const editor = screen.getByLabelText('Document editor');
    fireEvent.change(editor, { target: { value: '# Live Heading' } });

    expect(onChange).toHaveBeenCalledWith('# Live Heading', 'markdown');
    expect(onPreview).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(LIVE_PREVIEW_DEBOUNCE_MS);
    });
    expect(onPreview).toHaveBeenCalledTimes(1);
    expect(onPreview).toHaveBeenCalledWith('# Live Heading', 'markdown');

    onPreview.mockClear();
    rerender(
      <PasteInput
        content="# Live Heading"
        type="markdown"
        onChange={onChange}
        onPreview={onPreview}
        onClear={vi.fn()}
        livePreview={false}
        onLivePreviewChange={vi.fn()}
      />
    );

    fireEvent.change(editor, { target: { value: '# Edited Offline' } });
    act(() => {
      vi.advanceTimersByTime(LIVE_PREVIEW_DEBOUNCE_MS + 100);
    });
    expect(onPreview).not.toHaveBeenCalled();

    vi.useRealTimers();
  });

  it('flushes content when Live Preview is toggled on', () => {
    const onLivePreviewChange = vi.fn();
    const onPreview = vi.fn();

    render(
      <PasteInput
        content="# Ready"
        type="markdown"
        onChange={vi.fn()}
        onPreview={onPreview}
        onClear={vi.fn()}
        livePreview={false}
        onLivePreviewChange={onLivePreviewChange}
      />
    );

    fireEvent.click(screen.getByLabelText('Live Preview'));
    expect(onLivePreviewChange).toHaveBeenCalledWith(true);
    expect(onPreview).toHaveBeenCalledWith('# Ready', 'markdown');
  });

  it('applies Markdown formatting toolbar actions and disables toolbar in HTML mode', () => {
    const onChange = vi.fn();

    const { rerender } = render(
      <PasteInput
        content="Hello"
        type="markdown"
        onChange={onChange}
        onPreview={vi.fn()}
        onClear={vi.fn()}
        livePreview={false}
        onLivePreviewChange={vi.fn()}
      />
    );

    const editor = screen.getByLabelText('Document editor') as HTMLTextAreaElement;
    editor.setSelectionRange(0, 5);
    fireEvent.click(screen.getByRole('button', { name: 'Bold' }));
    expect(onChange).toHaveBeenCalledWith('**Hello**', 'markdown');

    rerender(
      <PasteInput
        content="<p>Hello</p>"
        type="html"
        onChange={onChange}
        onPreview={vi.fn()}
        onClear={vi.fn()}
        livePreview={false}
        onLivePreviewChange={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'Bold' })).toBeDisabled();
    expect(screen.getByText('HTML mode')).toBeInTheDocument();
  });

  it('renders live document stats and auto-save status', () => {
    render(
      <PasteInput
        content="One two three"
        type="markdown"
        onChange={vi.fn()}
        onPreview={vi.fn()}
        onClear={vi.fn()}
        livePreview={true}
        onLivePreviewChange={vi.fn()}
        autoSaveStatus="saved"
      />
    );

    expect(screen.getByTestId('document-stats')).toHaveTextContent(
      '3 words · 13 chars · < 1 min read'
    );
    expect(screen.getByTestId('autosave-status')).toHaveTextContent('Auto-saved');
  });
});
