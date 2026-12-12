import { UNIT } from '../core/sizes.js';

const MARGIN = 24;
const GAPS = { least: 8, wanted: 16 };

/** How many cells a display holds, and the room around and between them, before scaling. */
export interface Spacing {
  columns: number;
  rows: number;
  margin: number;
  gaps: { x: number; y: number };
}

const mostCells = (length: number) => Math.max(1, Math.floor((length - 2 * MARGIN + GAPS.least) / (UNIT + GAPS.least)));

function spaced(width: number, height: number, columns: number, rows: number): Spacing {
  const spare = (length: number, count: number) => length - 2 * MARGIN - count * UNIT - (count - 1) * GAPS.least;
  const [spareX, spareY] = [spare(width, columns), spare(height, rows)];
  const leftForMargins = (left: number, count: number) => (left - (count - 1) * (GAPS.wanted - GAPS.least)) / 2;
  const extra = Math.max(0, Math.min(leftForMargins(spareX, columns), leftForMargins(spareY, rows)));
  const gap = (left: number, count: number) => count > 1 ? GAPS.least + (left - 2 * extra) / (count - 1) : GAPS.wanted;
  return { columns, rows, margin: MARGIN + extra, gaps: { x: gap(spareX, columns), y: gap(spareY, rows) } };
}

const unevenness = ({ margin, gaps: { x, y } }: Spacing) =>
  (x - GAPS.wanted) ** 2 + (y - GAPS.wanted) ** 2 + (x - y) ** 2 + ((margin - MARGIN) / 4) ** 2;

/**
 * Fits cells into a `width` by `height` display with the same margin on every side: the space left over goes to the
 * margins and the gaps, picking whichever count of cells keeps the gaps closest to even.
 */
export function spacingFor(width: number, height: number): Spacing {
  const [columns, rows] = [mostCells(width), mostCells(height)];
  const counts = (most: number) => most > 2 ? [most, most - 1] : [most];
  return counts(columns).flatMap(across => counts(rows).map(down => spaced(width, height, across, down)))
    .reduce((best, next) => unevenness(next) < unevenness(best) ? next : best);
}
