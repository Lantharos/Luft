import St from 'gi://St';

import type { WidgetSize } from './types.js';

export interface Span { columns: number; rows: number; }

export const SPANS: Record<WidgetSize, Span> = {
  small: { columns: 1, rows: 1 },
  wide: { columns: 2, rows: 1 },
  tall: { columns: 1, rows: 2 },
  large: { columns: 2, rows: 2 },
  'extra-wide': { columns: 4, rows: 1 },
  'extra-large': { columns: 4, rows: 2 },
};
export const SIZES = Object.keys(SPANS) as WidgetSize[];

export const UNIT = 168;
export const GAP = 16;
export const CORNERS = 24;

export const scaleFactor = () => St.ThemeContext.get_for_stage(global.stage).scale_factor;

export function pixelsOf(size: WidgetSize): { width: number; height: number } {
  const scale = scaleFactor();
  const { columns, rows } = SPANS[size];
  return { width: (columns * UNIT + (columns - 1) * GAP) * scale, height: (rows * UNIT + (rows - 1) * GAP) * scale };
}

export function sizeOfSpan(columns: number, rows: number): WidgetSize | null {
  return (Object.entries(SPANS) as [WidgetSize, Span][]).find(([, span]) => span.columns === columns && span.rows === rows)?.[0] ?? null;
}
