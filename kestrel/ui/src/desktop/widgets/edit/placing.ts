import { GAP, SPANS, UNIT, scaleFactor, sizeOfSpan } from '../core/sizes.js';
import type { WidgetKind, WidgetSize } from '../core/types.js';
import { type Board, type Cell, overlaps, type Rect } from '../desktop/grid.js';

export interface Target { board: Board; cell: Cell; size: WidgetSize; rect: Rect; }

export function boardAt(boards: readonly Board[], x: number, y: number, fallback: Board): Board {
  return boards.find(board => board.contains(x, y)) ?? fallback;
}

/** Where a widget of `size` with its top left corner near `x`, `y` lands, kept clear of `others`. */
export function landing(board: Board, x: number, y: number, size: WidgetSize, others: readonly Rect[]): Target | null {
  if (!board.fits(size)) return null;
  const cell = board.nearestFree(board.cellAt(x, y, size), size, others);
  return cell && { board, cell, size, rect: board.rectOf(cell, size) };
}

/** The size of `kind` closest to a widget stretched to `width` by `height`. */
export function stretchedSize(kind: WidgetKind, width: number, height: number): WidgetSize {
  const pitch = (UNIT + GAP) * scaleFactor();
  const columns = Math.max(1, Math.round((width + GAP * scaleFactor()) / pitch));
  const rows = Math.max(1, Math.round((height + GAP * scaleFactor()) / pitch));
  const exact = sizeOfSpan(Math.min(columns, 2), Math.min(rows, 2));
  if (exact && kind.sizes.includes(exact)) return exact;
  return [...kind.sizes].sort((a, b) =>
    Math.hypot(SPANS[a].columns - columns, SPANS[a].rows - rows) - Math.hypot(SPANS[b].columns - columns, SPANS[b].rows - rows))[0];
}

export const clearOf = (rects: readonly Rect[], rect: Rect) => !rects.some(other => overlaps(rect, other));
