import type { PdfSettings } from '../types';

export const PAGE_DIMENSIONS_MM: Record<
  PdfSettings['pageFormat'],
  { width: number; height: number }
> = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
  Legal: { width: 215.9, height: 355.6 },
};

/** CSS pixels per millimeter at standard 96 DPI (96 / 25.4). */
export const MM_TO_PX = 96 / 25.4;

export function getPageDimensionsMm(
  pageFormat: PdfSettings['pageFormat'],
  orientation: PdfSettings['orientation']
): { width: number; height: number } {
  const base = PAGE_DIMENSIONS_MM[pageFormat];
  return orientation === 'landscape'
    ? { width: base.height, height: base.width }
    : { width: base.width, height: base.height };
}
