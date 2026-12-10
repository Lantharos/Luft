import { GAP, SPANS, UNIT, type Span } from '../core/sizes.js';
import type { WidgetSize } from '../core/types.js';

export interface Rect { x: number; y: number; width: number; height: number; }
export interface Cell { column: number; row: number; }

const MARGIN = 24;

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The cells widgets snap to on one display, from the corner of the area windows use where reading starts. */
export class Board {
  readonly columns: number;
  readonly rows: number;
  private readonly pitch: number;
  private readonly unit: number;
  private readonly left: number;
  private readonly top: number;

  constructor(readonly display: string, readonly monitor: number, readonly area: Rect, scale: number, private readonly rightToLeft: boolean) {
    this.unit = UNIT * scale;
    this.pitch = (UNIT + GAP) * scale;
    const margin = MARGIN * scale;
    this.columns = Math.max(1, Math.floor((area.width - 2 * margin + GAP * scale) / this.pitch));
    this.rows = Math.max(1, Math.floor((area.height - 2 * margin + GAP * scale) / this.pitch));
    const width = this.columns * this.pitch - GAP * scale;
    this.left = Math.round(rightToLeft ? area.x + area.width - margin - width : area.x + margin);
    this.top = Math.round(area.y + margin);
  }

  private columnX(column: number, span: Span): number {
    const shown = this.rightToLeft ? this.columns - column - span.columns : column;
    return this.left + shown * this.pitch;
  }

  rectOf({ column, row }: Cell, size: WidgetSize): Rect {
    const span = SPANS[size];
    return {
      x: this.columnX(column, span), y: this.top + row * this.pitch,
      width: span.columns * this.unit + (span.columns - 1) * (this.pitch - this.unit),
      height: span.rows * this.unit + (span.rows - 1) * (this.pitch - this.unit),
    };
  }

  /** The cell a widget of `size` whose top left corner is at `x`, `y` snaps to. */
  cellAt(x: number, y: number, size: WidgetSize): Cell {
    const span = SPANS[size];
    const along = Math.round((x - this.left) / this.pitch);
    const column = this.rightToLeft ? this.columns - along - span.columns : along;
    return this.clamp({ column, row: Math.round((y - this.top) / this.pitch) }, size);
  }

  clamp({ column, row }: Cell, size: WidgetSize): Cell {
    const span = SPANS[size];
    return { column: Math.max(0, Math.min(column, this.columns - span.columns)), row: Math.max(0, Math.min(row, this.rows - span.rows)) };
  }

  /** Desktop icons share this grid at half its pitch, so two of them fill a widget's cell each way. */
  get iconCell(): number {
    return this.pitch / 2;
  }

  /** Where the icon cells start, from the top left corner of the work area, and how many there are. */
  iconFrame(): { x: number; y: number; columns: number; rows: number } {
    return { x: this.left - this.area.x, y: this.top - this.area.y, columns: 2 * this.columns, rows: 2 * this.rows };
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
