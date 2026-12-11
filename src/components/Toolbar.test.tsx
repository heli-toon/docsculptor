import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Toolbar } from './Toolbar';
import type { ExportFormat, MarkdownFile } from '../types';

const currentFile: MarkdownFile = {
  name: 'guide.md',
  content: '# Guide',
  type: 'markdown',
  size: 7,
  lastModified: Date.now(),
};

describe('Toolbar export format menu', () => {
  it('dispatches the selected non-PDF export format and closes the menu', () => {
    const onExport = vi.fn();
    const onExportFormat = vi.fn<(format: ExportFormat) => void>();

    render(
      <Toolbar
        currentFile={currentFile}
        onExport={onExport}
        onExportFormat={onExportFormat}
        onSettingsToggle={vi.fn()}
        isExporting={false}
        exportProgress={0}
        settingsOpen={false}
        canExport
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'More export formats' }));
    expect(screen.getByRole('menu', { name: 'Export formats' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: /Standalone HTML/i }));

    expect(onExportFormat).toHaveBeenCalledWith('html');
    expect(screen.queryByRole('menu', { name: 'Export formats' })).not.toBeInTheDocument();
  });

  it('keeps PDF as the primary action and routes it through the format handler', () => {
    const onExport = vi.fn();
    const onExportFormat = vi.fn<(format: ExportFormat) => void>();

    render(
      <Toolbar
        currentFile={currentFile}
        onExport={onExport}
        onExportFormat={onExportFormat}
        onSettingsToggle={vi.fn()}
        isExporting={false}
        exportProgress={0}
        settingsOpen={false}
        canExport
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Export PDF' }));

    expect(onExport).toHaveBeenCalledTimes(1);
    expect(onExportFormat).not.toHaveBeenCalled();
  });

  it('disables source export when no document is loaded', () => {
    render(
      <Toolbar
        currentFile={null}
        onExport={vi.fn()}
        onExportFormat={vi.fn()}
        onSettingsToggle={vi.fn()}
        isExporting={false}
        exportProgress={0}
        settingsOpen={false}
        canExport
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'More export formats' }));

    expect(screen.getByRole('menuitem', { name: /Source document/i })).toBeDisabled();
    expect(screen.getByRole('menuitem', { name: /PDF/i })).toBeEnabled();
  });
});
