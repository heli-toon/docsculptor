import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BODY_FONT_OPTIONS, CODE_FONT_OPTIONS, HEADING_FONT_OPTIONS } from '../constants/fonts';
import { DEFAULT_PDF_SETTINGS } from '../utils/settingsStorage';
import type { PdfSettings } from '../types';
import { Settings } from './Settings';

const createSettings = (overrides?: Partial<PdfSettings>): PdfSettings => ({
  ...DEFAULT_PDF_SETTINGS,
  margins: { ...DEFAULT_PDF_SETTINGS.margins },
  fontSize: { ...DEFAULT_PDF_SETTINGS.fontSize },
  fonts: { ...DEFAULT_PDF_SETTINGS.fonts },
  ...overrides,
});

describe('Settings component', () => {
  it('renders Arial in Body Font options and all curated font choices', () => {
    render(
      <Settings
        settings={createSettings()}
        onSettingsChange={vi.fn()}
        isOpen={true}
        onToggle={vi.fn()}
      />
    );

    const bodySelect = screen.getByLabelText('Body Font') as HTMLSelectElement;
    const headingSelect = screen.getByLabelText('Heading Font') as HTMLSelectElement;
    const codeSelect = screen.getByLabelText('Code Font') as HTMLSelectElement;

    const bodyValues = Array.from(bodySelect.options).map((opt) => opt.value);
    const headingValues = Array.from(headingSelect.options).map((opt) => opt.value);
    const codeValues = Array.from(codeSelect.options).map((opt) => opt.value);

    expect(bodyValues).toEqual(BODY_FONT_OPTIONS.map((opt) => opt.value));
    expect(headingValues).toEqual(HEADING_FONT_OPTIONS.map((opt) => opt.value));
    expect(codeValues).toEqual(CODE_FONT_OPTIONS.map((opt) => opt.value));

    const arialOption = within(bodySelect).getByRole('option', { name: 'Body: Arial' }) as HTMLOptionElement;
    expect(arialOption.value).toBe('Arial, Helvetica, sans-serif');
  });

  it('updates body font when Arial is selected', () => {
    const onSettingsChange = vi.fn();
    render(
      <Settings
        settings={createSettings()}
        onSettingsChange={onSettingsChange}
        isOpen={true}
        onToggle={vi.fn()}
      />
    );

    const bodySelect = screen.getByLabelText('Body Font');
    fireEvent.change(bodySelect, { target: { value: 'Arial, Helvetica, sans-serif' } });

    expect(onSettingsChange).toHaveBeenCalledTimes(1);
    const updated = onSettingsChange.mock.calls[0][0] as PdfSettings;
    expect(updated.fonts.body).toBe('Arial, Helvetica, sans-serif');
  });

  it('renders and updates Code Font selector and Code Size slider', () => {
    const onSettingsChange = vi.fn();
    render(
      <Settings
        settings={createSettings()}
        onSettingsChange={onSettingsChange}
        isOpen={true}
        onToggle={vi.fn()}
      />
    );

    const codeSelect = screen.getByLabelText('Code Font');
    fireEvent.change(codeSelect, { target: { value: '"JetBrains Mono", monospace' } });

    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({
        fonts: expect.objectContaining({
          code: '"JetBrains Mono", monospace',
        }),
      })
    );

    const codeSizeSlider = screen.getByLabelText('Code Size') as HTMLInputElement;
    expect(codeSizeSlider.type).toBe('range');
    expect(codeSizeSlider.min).toBe('8');
    expect(codeSizeSlider.max).toBe('22');

    fireEvent.change(codeSizeSlider, { target: { value: '15' } });
    expect(onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        fontSize: expect.objectContaining({
          code: 15,
        }),
      })
    );
  });

  it('invokes onReset when Reset to Defaults is clicked', () => {
    const onReset = vi.fn();
    render(
      <Settings
        settings={createSettings()}
        onSettingsChange={vi.fn()}
        onReset={onReset}
        isOpen={true}
        onToggle={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reset to Defaults' }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('renders Cover Page toggle and reveals cover metadata inputs when enabled', () => {
    const onSettingsChange = vi.fn();
    const { rerender } = render(
      <Settings
        settings={createSettings({ includeCoverPage: false })}
        onSettingsChange={onSettingsChange}
        isOpen={true}
        onToggle={vi.fn()}
      />
    );

    const coverToggle = screen.getByLabelText('Cover Page') as HTMLInputElement;
    expect(coverToggle.checked).toBe(false);
    expect(screen.queryByLabelText('Cover Subtitle')).not.toBeInTheDocument();

    fireEvent.click(coverToggle);
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({ includeCoverPage: true })
    );

    rerender(
      <Settings
        settings={createSettings({ includeCoverPage: true })}
        onSettingsChange={onSettingsChange}
        isOpen={true}
        onToggle={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText('Cover Title'), {
      target: { value: 'Annual Report' },
    });
    expect(onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ coverTitle: 'Annual Report' })
    );

    fireEvent.change(screen.getByLabelText('Cover Subtitle'), {
      target: { value: 'Q4 Summary' },
    });
    expect(onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ coverSubtitle: 'Q4 Summary' })
    );

    fireEvent.change(screen.getByLabelText('Cover Author'), {
      target: { value: 'Ada Lovelace' },
    });
    expect(onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ coverAuthor: 'Ada Lovelace' })
    );
  });

  it('renders Header Text and Footer Text inputs with template token hints', () => {
    const onSettingsChange = vi.fn();
    render(
      <Settings
        settings={createSettings()}
        onSettingsChange={onSettingsChange}
        isOpen={true}
        onToggle={vi.fn()}
      />
    );

    expect(screen.getByText('{{title}}')).toBeInTheDocument();
    expect(screen.getByText('{{page}}')).toBeInTheDocument();
    expect(screen.getByText('{{totalPages}}')).toBeInTheDocument();
    expect(screen.getByText('{{date}}')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Header Text'), {
      target: { value: '{{title}}' },
    });
    expect(onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ headerText: '{{title}}' })
    );

    fireEvent.change(screen.getByLabelText('Footer Text'), {
      target: { value: 'Page {{page}} of {{totalPages}}' },
    });
    expect(onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ footerText: 'Page {{page}} of {{totalPages}}' })
    );
  });

  it('applies built-in presets and supports saving and deleting custom presets', () => {
    const onSettingsChange = vi.fn();
    const onNotify = vi.fn();

    const { unmount } = render(
      <Settings
        settings={createSettings()}
        onSettingsChange={onSettingsChange}
        onNotify={onNotify}
        isOpen={true}
        onToggle={vi.fn()}
      />
    );

    // Apply Academic Paper preset
    fireEvent.click(screen.getByRole('button', { name: /Academic Paper/i }));
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({
        pageFormat: 'Letter',
        margins: { top: 25, right: 25, bottom: 25, left: 25 },
        fonts: expect.objectContaining({
          body: '"Times New Roman", Times, serif',
          headings: '"Merriweather", Georgia, serif',
        }),
        fontSize: expect.objectContaining({ body: 12, headings: 22 }),
      })
    );

    // Save a custom preset
    const nameInput = screen.getByLabelText('Custom preset name');
    fireEvent.change(nameInput, { target: { value: 'My Studio Spec' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByRole('button', { name: /^My Studio Spec/i })).toBeInTheDocument();
    expect(onNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'success',
        title: 'Saved preset "My Studio Spec"',
      })
    );

    // Custom preset persists across remount
    unmount();
    render(
      <Settings
        settings={createSettings({ pageFormat: 'Legal' })}
        onSettingsChange={onSettingsChange}
        onNotify={onNotify}
        isOpen={true}
        onToggle={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /^My Studio Spec/i })).toBeInTheDocument();

    // Delete custom preset
    fireEvent.click(screen.getByRole('button', { name: 'Delete preset My Studio Spec' }));
    expect(screen.queryByRole('button', { name: /^My Studio Spec/i })).not.toBeInTheDocument();
  });
});
