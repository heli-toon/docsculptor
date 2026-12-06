import React, { useState } from 'react';
import {
  BODY_FONT_OPTIONS,
  CODE_FONT_OPTIONS,
  HEADING_FONT_OPTIONS,
  type FontOption,
} from '../constants/fonts';
import { FontSelect } from './FontSelect';
import { PDF_TEMPLATE_TOKENS } from '../utils/pdfTokens';
import type { PdfSettings } from '../types';

const MIN_MARGIN_MM = 0;
const MAX_MARGIN_MM = 50;
const MIN_CONTENT_SIZE_MM = 20;

const PAGE_SIZES_MM = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
  Legal: { width: 215.9, height: 355.6 },
} as const;

type MarginSide = keyof PdfSettings['margins'];
type FontTarget = keyof PdfSettings['fonts'];

const FONT_SELECTORS: ReadonlyArray<{
  key: FontTarget;
  title: string;
  prefix: string;
  iconClass: string;
  options: readonly FontOption[];
  groupByCategory: boolean;
}> = [
  {
    key: 'body',
    title: 'Body Font',
    prefix: 'Body',
    iconClass: 'bi-fonts',
    options: BODY_FONT_OPTIONS,
    groupByCategory: true,
  },
  {
    key: 'headings',
    title: 'Heading Font',
    prefix: 'Heading',
    iconClass: 'bi-type-h1',
    options: HEADING_FONT_OPTIONS,
    groupByCategory: true,
  },
  {
    key: 'code',
    title: 'Code Font',
    prefix: 'Code',
    iconClass: 'bi-code-slash',
    options: CODE_FONT_OPTIONS,
    groupByCategory: false,
  },
];

const FONT_SIZE_CONTROLS: ReadonlyArray<{
  key: keyof PdfSettings['fontSize'];
  label: string;
  min: number;
  max: number;
}> = [
  { key: 'body', label: 'Body Size', min: 10, max: 24 },
  { key: 'headings', label: 'Heading Size', min: 16, max: 48 },
  { key: 'code', label: 'Code Size', min: 8, max: 22 },
];

interface SettingsProps {
  settings: PdfSettings;
  onSettingsChange: (settings: PdfSettings) => void;
  onReset?: () => void;
  isOpen: boolean;
  onToggle: () => void;
}

export const Settings: React.FC<SettingsProps> = ({
  settings,
  onSettingsChange,
  onReset,
  isOpen,
  onToggle
}) => {
  const [marginError, setMarginError] = useState<string | null>(null);

  const updateSettings = (updates: Partial<PdfSettings>) => {
    onSettingsChange({ ...settings, ...updates });
  };

  const updateNestedSettings = <K extends keyof PdfSettings>(
    section: K,
    updates: Partial<PdfSettings[K]>
  ) => {
    onSettingsChange({
      ...settings,
      [section]: {
        ...(settings[section] as object),
        ...updates
      }
    });
  };

  const updateMargin = (side: MarginSide, value: number) => {
    if (!Number.isFinite(value) || value < MIN_MARGIN_MM || value > MAX_MARGIN_MM) {
      setMarginError(`Each margin must be between ${MIN_MARGIN_MM} and ${MAX_MARGIN_MM} mm.`);
      return;
    }

    const margins = { ...settings.margins, [side]: value };
    const pageSize = PAGE_SIZES_MM[settings.pageFormat];
    const pageWidth = settings.orientation === 'portrait' ? pageSize.width : pageSize.height;
    const pageHeight = settings.orientation === 'portrait' ? pageSize.height : pageSize.width;

    if (margins.left + margins.right > pageWidth - MIN_CONTENT_SIZE_MM) {
      setMarginError(`Left and right margins must leave at least ${MIN_CONTENT_SIZE_MM} mm of page width.`);
      return;
    }

    if (margins.top + margins.bottom > pageHeight - MIN_CONTENT_SIZE_MM) {
      setMarginError(`Top and bottom margins must leave at least ${MIN_CONTENT_SIZE_MM} mm of page height.`);
      return;
    }

    setMarginError(null);
    updateNestedSettings('margins', { [side]: value });
  };

  return (
    <div
      data-settings-panel
      data-print-hide
      className={`
      fixed right-0 top-0 h-full w-full sm:w-80 bg-white dark:bg-gray-900 border-l border-gray-200 dark:border-gray-700 
      transform transition-transform duration-300 ease-in-out z-40 shadow-2xl
      ${isOpen ? 'translate-x-0' : 'translate-x-full'}
    `}>
      <div className="p-6 h-full overflow-y-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
              Export Settings
            </h2>
            <p className="text-xs text-gray-500 mt-1 uppercase tracking-wider">Customize your output</p>
          </div>
          <button title='Close Settings'
            type='button'
            onClick={onToggle}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors cursor-pointer"
          >
            <i className="bi bi-x-lg text-gray-500" />
          </button>
        </div>

        <div className="space-y-8">
          {/* Document Features Section */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Document Features</h3>
            
            <div className="space-y-3">
              {/* Table of Contents */}
              <div className="p-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Table of Contents</span>
                  <input
                    type="checkbox"
                    checked={settings.includeTableOfContents}
                    onChange={(e) => updateSettings({ includeTableOfContents: e.target.checked })}
                    className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                  />
                </label>
                {settings.includeTableOfContents && (
                  <input
                    type="text"
                    placeholder="TOC Title (e.g. Table of Contents)"
                    value={settings.tocTitle || ''}
                    onChange={(e) => updateSettings({ tocTitle: e.target.value })}
                    className="w-full p-2 text-xs border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                  />
                )}
              </div>

              {/* Cover Page */}
              <div className="p-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Cover Page</span>
                  <input
                    type="checkbox"
                    checked={settings.includeCoverPage}
                    onChange={(e) => updateSettings({ includeCoverPage: e.target.checked })}
                    className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                  />
                </label>
                {settings.includeCoverPage && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      aria-label="Cover Title"
                      placeholder="Title override (defaults to document title)"
                      value={settings.coverTitle || ''}
                      onChange={(e) => updateSettings({ coverTitle: e.target.value })}
                      className="w-full p-2 text-xs border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                    <input
                      type="text"
                      aria-label="Cover Subtitle"
                      placeholder="Subtitle (optional)"
                      value={settings.coverSubtitle || ''}
                      onChange={(e) => updateSettings({ coverSubtitle: e.target.value })}
                      className="w-full p-2 text-xs border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                    <input
                      type="text"
                      aria-label="Cover Author"
                      placeholder="Author (optional)"
                      value={settings.coverAuthor || ''}
                      onChange={(e) => updateSettings({ coverAuthor: e.target.value })}
                      className="w-full p-2 text-xs border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                    />
                  </div>
                )}
              </div>

              {/* Page Numbers */}
              <div className="p-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Page Numbers</span>
                  <input
                    type="checkbox"
                    checked={settings.includePageNumbers}
                    onChange={(e) => updateSettings({ includePageNumbers: e.target.checked })}
                    className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                  />
                </label>
                {settings.includePageNumbers && (
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={settings.pageNumberStyle}
                      onChange={(e) => updateSettings({
                        pageNumberStyle: e.target.value as PdfSettings['pageNumberStyle']
                      })}
                      className="w-full p-2 text-xs border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800"
                    >
                      <option value="simple">Style: 1</option>
                      <option value="total">Style: 1 / 10</option>
                      <option value="accent">Style: — 1 —</option>
                    </select>
                    <select
                      value={settings.pageNumberPosition}
                      onChange={(e) => updateSettings({
                        pageNumberPosition: e.target.value as PdfSettings['pageNumberPosition']
                      })}
                      className="w-full p-2 text-xs border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800"
                    >
                      <option value="bottom-right">Bottom Right</option>
                      <option value="bottom-center">Bottom Center</option>
                      <option value="top-right">Top Right</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Running Headers & Footers */}
              <div className="p-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl space-y-3">
                <div className="space-y-1">
                  <label htmlFor="pdf-header-text" className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Header Text
                  </label>
                  <input
                    id="pdf-header-text"
                    type="text"
                    placeholder="e.g. {{title}}"
                    value={settings.headerText}
                    onChange={(e) => updateSettings({ headerText: e.target.value })}
                    className="w-full p-2 text-xs border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="pdf-footer-text" className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Footer Text
                  </label>
                  <input
                    id="pdf-footer-text"
                    type="text"
                    placeholder="e.g. Page {{page}} of {{totalPages}}"
                    value={settings.footerText}
                    onChange={(e) => updateSettings({ footerText: e.target.value })}
                    className="w-full p-2 text-xs border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                  />
                </div>
                <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                  Tokens:{' '}
                  {PDF_TEMPLATE_TOKENS.map((token, index) => (
                    <React.Fragment key={token}>
                      {index > 0 && ', '}
                      <code className="px-1 py-0.5 rounded bg-gray-200/70 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                        {token}
                      </code>
                    </React.Fragment>
                  ))}
                </p>
              </div>
            </div>
          </section>

          {/* Export Settings Section */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Export Config</h3>
            
            <div className="space-y-4">
              {/* Export Mode */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => updateSettings({ exportMode: 'image' })}
                  className={`p-2 text-xs border rounded-lg transition-all ${
                    settings.exportMode === 'image'
                      ? 'bg-blue-500 text-white border-blue-500 shadow-md'
                      : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300'
                  }`}
                >
                  Image Mode
                </button>
                <button
                  onClick={() => updateSettings({ exportMode: 'text' })}
                  className={`p-2 text-xs border rounded-lg transition-all ${
                    settings.exportMode === 'text'
                      ? 'bg-blue-500 text-white border-blue-500 shadow-md'
                      : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300'
                  }`}
                >
                  Text Mode
                </button>
              </div>

              {/* Page Format & Orientation */}
              <div className="grid grid-cols-2 gap-2">
                <select title='Page Format'
                  value={settings.pageFormat}
                  onChange={(e) => updateSettings({
                    pageFormat: e.target.value as PdfSettings['pageFormat']
                  })}
                  className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800"
                >
                  <option value="A4">A4</option>
                  <option value="Letter">Letter</option>
                  <option value="Legal">Legal</option>
                </select>
                <select title='Orientation'
                  value={settings.orientation}
                  onChange={(e) => updateSettings({
                    orientation: e.target.value as PdfSettings['orientation']
                  })}
                  className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>
            </div>
          </section>

          {/* Typography Section */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Typography</h3>
            
            <div className="space-y-4">
              {/* Font Families */}
              <div className="space-y-3">
                {FONT_SELECTORS.map(({ key, title, prefix, iconClass, options, groupByCategory }) => (
                  <div key={key} className="flex items-center space-x-2">
                    <i className={`bi ${iconClass} text-gray-400`} />
                    <FontSelect
                      label={title}
                      prefix={prefix}
                      value={settings.fonts[key]}
                      onChange={(value) => updateNestedSettings('fonts', { [key]: value })}
                      options={options}
                      groupByCategory={groupByCategory}
                      className="flex-1"
                    />
                  </div>
                ))}
              </div>

              {/* Font Sizes */}
              <div className="space-y-4 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl">
                {FONT_SIZE_CONTROLS.map(({ key, label, min, max }) => (
                  <div key={key}>
                    <div className="flex justify-between mb-1">
                      <span className="text-[10px] text-gray-500 uppercase">{label}</span>
                      <span className="text-[10px] font-bold text-blue-500">{settings.fontSize[key]}px</span>
                    </div>
                    <input
                      type="range"
                      aria-label={label}
                      min={min}
                      max={max}
                      value={settings.fontSize[key]}
                      onChange={(e) => updateNestedSettings('fontSize', { [key]: Number(e.target.value) })}
                      className="w-full accent-blue-500"
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Margins Section */}
          <section className="space-y-4" aria-labelledby="layout-margins-heading">
            <h3 id="layout-margins-heading" className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Layout Margins</h3>
            <div className="grid grid-cols-2 gap-3">
              {['top', 'right', 'bottom', 'left'].map((dir) => (
                <div key={dir} className="space-y-1">
                  <label className="text-[10px] text-gray-500 uppercase">{dir}</label>
                  <input
                    type="number"
                    min={MIN_MARGIN_MM}
                    max={MAX_MARGIN_MM}
                    step="1"
                    value={settings.margins[dir as keyof PdfSettings['margins']]}
                    onChange={(e) => updateMargin(dir as MarginSide, e.currentTarget.valueAsNumber)}
                    aria-invalid={marginError ? 'true' : undefined}
                    aria-describedby={marginError ? 'margin-error' : undefined}
                    className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded text-xs bg-white dark:bg-gray-800"
                  />
                </div>
              ))}
            </div>
            <p className="text-[10px] text-gray-500">0–50 mm per side. Opposing margins must leave space for content.</p>
            {marginError && (
              <p id="margin-error" role="alert" className="text-xs text-red-600 dark:text-red-400">
                {marginError}
              </p>
            )}
          </section>

          {onReset && (
            <section className="pt-4 pb-8 border-t border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={() => {
                  setMarginError(null);
                  onReset();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
                <span>Reset to Defaults</span>
              </button>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
