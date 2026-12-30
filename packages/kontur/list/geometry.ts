import { createMemo, type Accessor } from "@lantharos/adler";
import { grid, type Band, type Box } from "./grid.ts";
import { wall } from "./wall.ts";

export interface ListSection {
  key: string;
  label: string;
  count: number;
}

const HEADING = 36;

interface Options {
  count: Accessor<number>;
  sections: Accessor<readonly ListSection[] | null>;
  width: Accessor<number>;
  columns: Accessor<number>;
  rowHeight: Accessor<number>;
  /** Space between neighbours. */
  gap: number;
  /** How wide a picture is for its height, or null for an item that keeps to the columns. */
  shape?: Accessor<((index: number) => number | null) | null>;
  pictureHeight?: Accessor<number>;
}

/** Works out where every item goes, so only the visible ones are built. */
export function createGeometry({ count, sections, width, columns, rowHeight, gap, shape, pictureHeight }: Options) {
  function* bands(start: number, count: number, top: number): Generator<Band> {
    const ratio = shape?.();
    const cells = { width: width(), columns: columns(), rowHeight: rowHeight(), gap };
    if (!ratio) return yield grid({ start, count, top, ...cells });
    const end = start + count;
    for (let from = start, to = start; from < end; from = to) {
      const pictures = ratio(from) !== null;
      do to++;
      while (to < end && (ratio(to) !== null) === pictures);
      const place = { start: from, count: to - from, top };
      const band = pictures
        ? wall({ ...place, width: width(), height: pictureHeight!(), gap, ratio: (index) => ratio(index)! })
        : grid({ ...place, ...cells });
      yield band;
      top = band.bottom;
    }
  }

  const layout = createMemo(() => {
    const headings: (ListSection & { top: number })[] = [];
    const all: Band[] = [];
    let height = 0;
    let first = 0;
    for (const section of sections() ?? [{ key: "", label: "", count: count() }]) {
      if (section.key) {
        headings.push({ ...section, top: height });
        height += HEADING;
      }
      for (const band of bands(first, section.count, height)) {
        all.push(band);
        height = band.bottom;
      }
      first += section.count;
    }
    return { headings, bands: all, height };
  });

  const holding = (index: number) => layout().bands.findIndex(({ start, count }) => index < start + count);
  const box = (index: number): Box => layout().bands[holding(index)]!.box(index);

  function nearest(band: Band, row: number, { left, width }: Box): number {
    const [from, to] = band.row(row);
    const middle = left + width / 2;
    let best = from;
    let shortest = Infinity;
    for (let index = from; index < to; index++) {
      const other = band.box(index);
      const distance = Math.abs(other.left + other.width / 2 - middle);
      if (distance < shortest) [best, shortest] = [index, distance];
    }
    return best;
  }

  /** The item a row up or down, as close as there is to straight above or below. */
  function step(index: number, direction: -1 | 1): number {
    const at = holding(index);
    const { bands } = layout();
    const band = bands[at]!;
    const from = band.box(index);
    const row = band.rowOf(index) + direction;
    if (row >= 0 && row < band.rows) return nearest(band, row, from);
    const next = bands[at + direction];
    return next ? nearest(next, direction === 1 ? 0 : next.rows - 1, from) : index;
  }

  /** The item this far above or below. */
  function jump(index: number, distance: number): number {
    const { bands } = layout();
    const from = box(index);
    const y = from.top + distance;
    const band = bands.find(({ bottom }) => y < bottom) ?? bands.at(-1)!;
    return nearest(band, band.rowAt(y), from);
  }

  function rows(top: number, bottom: number) {
    return layout()
      .bands.filter((band) => band.bottom > top && band.top < bottom)
      .map((band) => ({ band, first: band.rowAt(top), last: band.rowAt(bottom) }));
  }

  function ranges(top: number, bottom: number) {
    return rows(top, bottom).map(({ band, first, last }) => ({ from: band.row(first)[0], to: band.row(last)[1] }));
  }

  function headings(top: number, bottom: number) {
    return layout().headings.filter((heading) => heading.top + HEADING > top && heading.top < bottom);
  }

  /** The items a rectangle touches. */
  function touching(left: number, right: number, top: number, bottom: number): number[] {
    const indices: number[] = [];
    for (const { band, first, last } of rows(top, bottom)) {
      for (let row = first; row <= last; row++) {
        const [from, to] = band.row(row);
        for (let index = from; index < to; index++) {
          const box = band.box(index);
          if (box.left < right && box.left + box.width > left && box.top < bottom && box.top + box.height > top)
            indices.push(index);
        }
      }
    }
    return indices;
  }

  return { height: () => layout().height, box, step, jump, ranges, headings, touching };
}

export type Geometry = ReturnType<typeof createGeometry>;
