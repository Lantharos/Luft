import { createMemo, type Accessor } from "@lantharos/adler";

export interface ListSection {
  key: string;
  label: string;
  count: number;
}

const HEADING = 36;

/** Works out where every item goes, so only the visible ones are built. */
export function createGeometry(
  count: Accessor<number>,
  sections: Accessor<readonly ListSection[] | null>,
  columns: Accessor<number>,
  rowHeight: Accessor<number>,
) {
  const layout = createMemo(() => {
    const titled = sections();
    let y = 0;
    let first = 0;
    const spans = (titled ?? [{ key: "", label: "", count: count() }]).map((section) => {
      const top = y;
      const origin = titled ? top + HEADING : top;
      const start = first;
      y = origin + Math.ceil(section.count / columns()) * rowHeight();
      first += section.count;
      return { ...section, top, origin, bottom: y, start };
    });
    return { spans, height: y };
  });

  function position(index: number) {
    const span = layout().spans.find(({ start, count }) => index < start + count)!;
    const local = index - span.start;
    return { top: span.origin + Math.floor(local / columns()) * rowHeight(), column: local % columns() };
  }

  /** The item a row up or down, in the same column where there is one. */
  function step(index: number, direction: -1 | 1): number {
    const { spans } = layout();
    const at = spans.findIndex(({ start, count }) => index < start + count);
    const { start, count } = spans[at]!;
    const local = index - start;
    const column = local % columns();
    const row = Math.floor(local / columns()) + direction;
    if (row >= 0 && row * columns() < count) return start + Math.min(count - 1, row * columns() + column);
    const next = spans.slice(direction === 1 ? at + 1 : 0, direction === 1 ? undefined : at);
    const span = (direction === 1 ? next : next.reverse()).find((span) => span.count > 0);
    if (!span) return index;
    const first = direction === 1 ? 0 : Math.floor((span.count - 1) / columns()) * columns();
    return span.start + Math.min(span.count - 1, first + column);
  }

  function ranges(top: number, bottom: number) {
    const found: { from: number; to: number }[] = [];
    for (const { origin, bottom: end, start, count } of layout().spans) {
      if (end <= top || origin >= bottom) continue;
      const from = Math.max(0, Math.floor((top - origin) / rowHeight())) * columns();
      const to = Math.min(count, Math.ceil((bottom - origin) / rowHeight()) * columns());
      if (from < to) found.push({ from: start + from, to: start + to });
    }
    return found;
  }

  function headings(top: number, bottom: number) {
    return layout().spans.filter((span) => span.key && span.top + HEADING > top && span.top < bottom);
  }

  /** The items a rectangle touches, given the width the columns share. */
  function touching(left: number, right: number, top: number, bottom: number, width: number): number[] {
    const cell = width / columns();
    const first = Math.max(0, Math.floor(left / cell));
    const last = Math.min(columns(), Math.ceil(right / cell));
    const indices: number[] = [];
    if (last <= first) return indices;
    for (const { from, to } of ranges(top, bottom)) {
      for (let row = from; row < to; row += columns()) {
        for (let index = row + first; index < Math.min(row + last, to); index++) indices.push(index);
      }
    }
    return indices;
  }

  return { height: () => layout().height, position, step, ranges, headings, touching };
}

export type Geometry = ReturnType<typeof createGeometry>;
