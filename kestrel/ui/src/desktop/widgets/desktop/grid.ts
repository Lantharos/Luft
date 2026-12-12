import { SPANS, UNIT, type Span } from '../core/sizes.js';
import type { WidgetSize } from '../core/types.js';
import { spacingFor } from './spacing.js';

export interface Rect { x: number; y: number; width: number; height: number; }
export interface Cell { column: number; row: number; }
export interface IconFrame { x: number; y: number; columns: number; rows: number; cell: { width: number; height: number }; }

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The cells widgets snap to on one display, spread so the margin around them is the same on every side. */
export class Board {
  readonly columns: number;
  readonly rows: number;
  private readonly unit: number;
  private readonly gaps: { x: number; y: number };
  private readonly left: number;
  private readonly top: number;

  constructor(readonly display: string, readonly monitor: number, readonly area: Rect, scale: number, private readonly rightToLeft: boolean) {
    const spacing = spacingFor(area.width / scale, area.height / scale);
    this.columns = spacing.columns;
    this.rows = spacing.rows;
    this.unit = UNIT * scale;
    this.gaps = { x: spacing.gaps.x * scale, y: spacing.gaps.y * scale };
    this.left = area.x + (area.width - this.length(this.columns, this.gaps.x)) / 2;
    this.top = area.y + (area.height - this.length(this.rows, this.gaps.y)) / 2;
  }

  private length(cells: number, gap: number): number {
    return cells * this.unit + (cells - 1) * gap;
  }

  private get pitch(): { x: number; y: number } {
    return { x: this.unit + this.gaps.x, y: this.unit + this.gaps.y };
  }

  private columnX(column: number, span: Span): number {
    const shown = this.rightToLeft ? this.columns - column - span.columns : column;
    return this.left + shown * this.pitch.x;
  }

  sizeOf(size: WidgetSize): { width: number; height: number } {
    const span = SPANS[size];
    return { width: Math.round(this.length(span.columns, this.gaps.x)), height: Math.round(this.length(span.rows, this.gaps.y)) };
  }

  rectOf({ column, row }: Cell, size: WidgetSize): Rect {
    return { x: Math.round(this.columnX(column, SPANS[size])), y: Math.round(this.top + row * this.pitch.y), ...this.sizeOf(size) };
  }

  /** How many cells across and down a widget stretched to `width` by `height` covers, to the nearest cell. */
  spanOf(width: number, height: number): Span {
    return {
      columns: Math.max(1, Math.round((width + this.gaps.x) / this.pitch.x)),
      rows: Math.max(1, Math.round((height + this.gaps.y) / this.pitch.y)),
    };
  }

  /** The cell a widget of `size` whose top left corner is at `x`, `y` snaps to. */
  cellAt(x: number, y: number, size: WidgetSize): Cell {
    const span = SPANS[size];
    const along = Math.round((x - this.left) / this.pitch.x);
    const column = this.rightToLeft ? this.columns - along - span.columns : along;
    return this.clamp({ column, row: Math.round((y - this.top) / this.pitch.y) }, size);
  }

  clamp({ column, row }: Cell, size: WidgetSize): Cell {
    const span = SPANS[size];
    return { column: Math.max(0, Math.min(column, this.columns - span.columns)), row: Math.max(0, Math.min(row, this.rows - span.rows)) };
  }

  /** Where the lines between cells run, and the edges half a gap outside them, across and down. */
  seams(): { xs: number[]; ys: number[] } {
    const lines = (start: number, count: number, gap: number, pitch: number) =>
      Array.from({ length: count + 1 }, (_, index) => start - gap / 2 + index * pitch);
    return { xs: lines(this.left, this.columns, this.gaps.x, this.pitch.x), ys: lines(this.top, this.rows, this.gaps.y, this.pitch.y) };
  }

  /** Desktop icons share this grid at half its pitch, so two of them fill a widget's cell each way, counted from the top left corner of the work area. */
  iconFrame(): IconFrame {
    return {
      x: this.left - this.area.x, y: this.top - this.area.y, columns: 2 * this.columns, rows: 2 * this.rows,
      cell: { width: this.pitch.x / 2, height: this.pitch.y / 2 },
    };
  }

  fits(size: WidgetSize): boolean {
    const span = SPANS[size];
    return span.columns <= this.columns && span.rows <= this.rows;
  }

  contains(x: number, y: number): boolean {
    const { area } = this;
    return x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height;
  }

  /** The free cell nearest to `wanted`, or `null` when nothing fits. */
  nearestFree(wanted: Cell, size: WidgetSize, taken: readonly Rect[]): Cell | null {
    const span = SPANS[size];
    let best: Cell | null = null;
    let bestDistance = Infinity;
    for (let column = 0; column + span.columns <= this.columns; column++) {
      for (let row = 0; row + span.rows <= this.rows; row++) {
        const distance = Math.hypot(column - wanted.column, row - wanted.row);
        if (distance >= bestDistance) continue;
        const rect = this.rectOf({ column, row }, size);
        if (taken.some(other => overlaps(rect, other))) continue;
        best = { column, row };
        bestDistance = distance;
      }
    }
    return best;
  }
}
