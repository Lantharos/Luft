export interface Rect { x: number; y: number; width: number; height: number; }
export interface Span { columns: number; rows: number; }
export interface Cell { width: number; height: number; }
export interface DesktopItem { readonly id: string; readonly span: Span; }
export interface Spot { area: number; x: number; y: number; }

export const ONE_CELL: Span = { columns: 1, rows: 1 };
const SETTLE_REACH = 3;

export interface Layout {
  readonly areas: readonly Rect[];
  readonly cell: Cell;
  readonly margin: number;
  readonly rightToLeft: boolean;
  /** What else is on the desktop, such as widgets, for icons to keep clear of. */
  readonly blocked: readonly Rect[];
}

export function sizeOf(layout: Layout, span: Span): { width: number; height: number } {
  return { width: span.columns * layout.cell.width, height: span.rows * layout.cell.height };
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

class Grid {
  readonly columns: number;
  readonly rows: number;
  private readonly taken: boolean[];

  constructor(private readonly layout: Layout, private readonly area: Rect) {
    this.columns = Math.max(1, Math.floor((area.width - 2 * layout.margin) / layout.cell.width));
    this.rows = Math.max(1, Math.floor((area.height - 2 * layout.margin) / layout.cell.height));
    this.taken = new Array(this.columns * this.rows).fill(false);
  }

  origin(column: number, row: number, span: Span): { x: number; y: number } {
    const { cell, margin, rightToLeft } = this.layout;
    const x = rightToLeft ? this.area.width - margin - (column + span.columns) * cell.width : margin + column * cell.width;
    return { x, y: margin + row * cell.height };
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
        if (!this.fits(column, row, span)) continue;
        const origin = this.origin(column, row, span);
        if (!free({ ...origin, ...sizeOf(this.layout, span) })) continue;
        this.take(column, row, span);
        return origin;
      }
    }
    return null;
  }
}

function lastResort(layout: Layout, span: Span): Spot {
  const area = layout.areas[0];
  const { width, height } = sizeOf(layout, span);
  return { area: 0, x: layout.rightToLeft ? layout.margin : area.width - layout.margin - width, y: area.height - layout.margin - height };
}

function clearOf(layout: Layout, area: number, others: readonly Rect[]): (rect: Rect) => boolean {
  const bounds = layout.areas[area];
  return rect => !others.some(other => overlaps({ ...rect, x: rect.x + bounds.x, y: rect.y + bounds.y }, other));
}

export function arrangeGrid(layout: Layout, items: readonly DesktopItem[]): Map<string, Spot> {
  const grids = layout.areas.map(area => new Grid(layout, area));
  const spots = new Map<string, Spot>();
  let area = 0;
  for (const item of items) {
    let origin = null;
    while (area < grids.length && !(origin = grids[area].claim(item.span, clearOf(layout, area, layout.blocked)))) area++;
    spots.set(item.id, origin ? { area, ...origin } : lastResort(layout, item.span));
  }
  return spots;
}

function clamped(layout: Layout, spot: Spot, span: Span): Spot {
  const area = layout.areas[spot.area];
  const { width, height } = sizeOf(layout, span);
  return {
    area: spot.area,
    x: Math.round(Math.max(0, Math.min(spot.x, area.width - width))),
    y: Math.round(Math.max(0, Math.min(spot.y, area.height - height))),
  };
}

export function placedRect(layout: Layout, spot: Spot, span: Span): Rect {
  const area = layout.areas[spot.area];
  return { x: area.x + spot.x, y: area.y + spot.y, ...sizeOf(layout, span) };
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
  const grids = layout.areas.map(area => new Grid(layout, area));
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
  const { width, height } = sizeOf(layout, span);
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
