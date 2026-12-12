export interface Rect { x: number; y: number; width: number; height: number; }
export interface Span { columns: number; rows: number; }
export interface Cell { width: number; height: number; }
export interface DesktopItem { readonly id: string; readonly span: Span; }
export interface Spot { area: number; x: number; y: number; }
/** Where the cells start on a display, from its top left corner, how many there are, and how big. */
export interface Frame { x: number; y: number; columns: number; rows: number; cell: Cell; }

export const ONE_CELL: Span = { columns: 1, rows: 1 };
const SETTLE_REACH = 3;

export interface Layout {
  readonly areas: readonly Rect[];
  readonly frames: readonly Frame[];
  readonly rightToLeft: boolean;
  /** What else is on the desktop, such as widgets, for icons to keep clear of. */
  readonly blocked: readonly Rect[];
}

export function sizeOf(layout: Layout, area: number, span: Span): { width: number; height: number } {
  const { cell } = layout.frames[area];
  return { width: span.columns * cell.width, height: span.rows * cell.height };
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

class Grid {
  readonly columns: number;
  readonly rows: number;
  private readonly taken: boolean[];

  constructor(private readonly layout: Layout, private readonly area: number) {
    this.columns = this.frame.columns;
    this.rows = this.frame.rows;
    this.taken = new Array(this.columns * this.rows).fill(false);
  }

  private get frame(): Frame {
    return this.layout.frames[this.area];
  }

  origin(column: number, row: number, span: Span): { x: number; y: number } {
    const { cell } = this.frame;
    const { rightToLeft } = this.layout;
    const shown = rightToLeft ? this.columns - column - span.columns : column;
    return { x: this.frame.x + shown * cell.width, y: this.frame.y + row * cell.height };
  }

  cellAt(x: number, y: number, span: Span): { column: number; row: number } {
    const { cell } = this.frame;
    const { rightToLeft } = this.layout;
    const along = Math.round((x - this.frame.x) / cell.width);
    const column = rightToLeft ? this.columns - along - span.columns : along;
    const clamp = (value: number, most: number) => Math.max(0, Math.min(value, most));
    return { column: clamp(column, this.columns - span.columns), row: clamp(Math.round((y - this.frame.y) / cell.height), this.rows - span.rows) };
  }

  private fits(column: number, row: number, span: Span): boolean {
    if (column + span.columns > this.columns || row + span.rows > this.rows) return false;
    for (let dx = 0; dx < span.columns; dx++)
      for (let dy = 0; dy < span.rows; dy++)
        if (this.taken[(column + dx) * this.rows + row + dy]) return false;
    return true;
  }

  private take(column: number, row: number, span: Span): void {
    for (let dx = 0; dx < span.columns; dx++)
      for (let dy = 0; dy < span.rows; dy++)
        this.taken[(column + dx) * this.rows + row + dy] = true;
  }

  claim(span: Span, free: (rect: Rect) => boolean = () => true): { x: number; y: number } | null {
    for (let column = 0; column < this.columns; column++) {
      for (let row = 0; row < this.rows; row++) {
        const origin = this.claimAt(column, row, span, free);
        if (origin) return origin;
      }
    }
    return null;
  }

  /** Claims the free cell nearest to `wanted`. */
  claimNear(wanted: { column: number; row: number }, span: Span, free: (rect: Rect) => boolean): { x: number; y: number } | null {
    const cells: [number, number, number][] = [];
    for (let column = 0; column < this.columns; column++)
      for (let row = 0; row < this.rows; row++) cells.push([Math.hypot(column - wanted.column, row - wanted.row), column, row]);
    cells.sort((a, b) => a[0] - b[0]);
    for (const [, column, row] of cells) {
      const origin = this.claimAt(column, row, span, free);
      if (origin) return origin;
    }
    return null;
  }

  private claimAt(column: number, row: number, span: Span, free: (rect: Rect) => boolean): { x: number; y: number } | null {
    if (!this.fits(column, row, span)) return null;
    const origin = this.origin(column, row, span);
    if (!free({ ...origin, ...sizeOf(this.layout, this.area, span) })) return null;
    this.take(column, row, span);
    return origin;
  }
}

function lastResort(layout: Layout, span: Span): Spot {
  const frame = layout.frames[0];
  const { width, height } = sizeOf(layout, 0, span);
  const right = frame.x + frame.columns * frame.cell.width - width;
  return { area: 0, x: layout.rightToLeft ? frame.x : right, y: frame.y + frame.rows * frame.cell.height - height };
}

function clearOf(layout: Layout, area: number, others: readonly Rect[]): (rect: Rect) => boolean {
  const bounds = layout.areas[area];
  return rect => !others.some(other => overlaps({ ...rect, x: rect.x + bounds.x, y: rect.y + bounds.y }, other));
}

/** Items snap to cells: a saved place goes to the free cell nearest it, and the rest fill the first free cells in order. */
export function arrangeGrid(layout: Layout, items: readonly DesktopItem[], saved: ReadonlyMap<string, Spot>): Map<string, Spot> {
  const grids = layout.frames.map((_, area) => new Grid(layout, area));
  const spots = new Map<string, Spot>();
  for (const item of items) {
    const spot = saved.get(item.id);
    if (!spot || spot.area >= grids.length) continue;
    const grid = grids[spot.area];
    const origin = grid.claimNear(grid.cellAt(spot.x, spot.y, item.span), item.span, clearOf(layout, spot.area, layout.blocked));
    if (origin) spots.set(item.id, { area: spot.area, ...origin });
  }
  let area = 0;
  for (const item of items) {
    if (spots.has(item.id)) continue;
    let origin = null;
    while (area < grids.length && !(origin = grids[area].claim(item.span, clearOf(layout, area, layout.blocked)))) area++;
    spots.set(item.id, origin ? { area, ...origin } : lastResort(layout, item.span));
  }
  return spots;
}

function clamped(layout: Layout, spot: Spot, span: Span): Spot {
  const area = layout.areas[spot.area];
  const { width, height } = sizeOf(layout, spot.area, span);
  return {
    area: spot.area,
    x: Math.round(Math.max(0, Math.min(spot.x, area.width - width))),
    y: Math.round(Math.max(0, Math.min(spot.y, area.height - height))),
  };
}

export function placedRect(layout: Layout, spot: Spot, span: Span): Rect {
  const area = layout.areas[spot.area];
  return { x: area.x + spot.x, y: area.y + spot.y, ...sizeOf(layout, spot.area, span) };
}

export function arrangeFree(layout: Layout, items: readonly DesktopItem[], saved: ReadonlyMap<string, Spot>): Map<string, Spot> {
  const spots = new Map<string, Spot>();
  const taken: Rect[] = [...layout.blocked];
  for (const item of items) {
    const spot = saved.get(item.id);
    if (!spot || spot.area >= layout.areas.length) continue;
    const fitted = settle(layout, spot, item.span, taken);
    spots.set(item.id, fitted);
    taken.push(placedRect(layout, fitted, item.span));
  }
  const grids = layout.frames.map((_, area) => new Grid(layout, area));
  for (const item of items) {
    if (spots.has(item.id)) continue;
    let spot: Spot | null = null;
    for (let area = 0; area < grids.length && !spot; area++) {
      const origin = grids[area].claim(item.span, clearOf(layout, area, taken));
      if (origin) spot = { area, ...origin };
    }
    spot ??= lastResort(layout, item.span);
    spots.set(item.id, spot);
    taken.push(placedRect(layout, spot, item.span));
  }
  return spots;
}

export function settle(layout: Layout, wanted: Spot, span: Span, others: readonly Rect[]): Spot {
  const start = clamped(layout, wanted, span);
  const area = layout.areas[start.area];
  const { width, height } = sizeOf(layout, start.area, span);
  const reach = { x: area.x + start.x - SETTLE_REACH * width, y: area.y + start.y - SETTLE_REACH * height, width: (2 * SETTLE_REACH + 1) * width, height: (2 * SETTLE_REACH + 1) * height };
  const near = others.filter(other => overlaps(other, reach));
  const free = (spot: Spot) => !near.some(other => overlaps(placedRect(layout, spot, span), other));
  if (free(start)) return start;
  const xs = [start.x, ...near.flatMap(other => [other.x - area.x - width, other.x - area.x + other.width])];
  const ys = [start.y, ...near.flatMap(other => [other.y - area.y - height, other.y - area.y + other.height])];
  let best = start;
  let bestDistance = Infinity;
  for (const x of xs) {
    for (const y of ys) {
      const candidate = clamped(layout, { area: start.area, x, y }, span);
      const distance = Math.hypot(candidate.x - start.x, candidate.y - start.y);
      if (distance < bestDistance && free(candidate)) {
        best = candidate;
        bestDistance = distance;
      }
    }
  }
  return best;
}

export function areaAt(layout: Layout, x: number, y: number): number {
  const index = layout.areas.findIndex(area => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height);
  return Math.max(0, index);
}
