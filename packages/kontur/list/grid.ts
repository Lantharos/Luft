export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Neighbouring items laid out the same way. */
export interface Band {
  start: number;
  count: number;
  top: number;
  bottom: number;
  rows: number;
  /** The row at a height, or the closest one. */
  rowAt: (y: number) => number;
  rowOf: (index: number) => number;
  /** The first item of a row, and the one after its last. */
  row: (row: number) => [from: number, to: number];
  box: (index: number) => Box;
}

interface Cells {
  start: number;
  count: number;
  top: number;
  width: number;
  columns: number;
  rowHeight: number;
  gap: number;
}

/** Rows of equal cells. */
export function grid({ start, count, top, width, columns, rowHeight, gap }: Cells): Band {
  const rows = Math.ceil(count / columns);
  const cell = width / columns;
  return {
    start,
    count,
    top,
    rows,
    bottom: top + rows * rowHeight,
    rowAt: (y) => Math.max(0, Math.min(rows - 1, Math.floor((y - top) / rowHeight))),
    rowOf: (index) => Math.floor((index - start) / columns),
    row: (row) => [start + row * columns, start + Math.min(count, (row + 1) * columns)],
    box: (index) => ({
      left: ((index - start) % columns) * cell + gap / 2,
      top: top + Math.floor((index - start) / columns) * rowHeight + gap / 2,
      width: cell - gap,
      height: rowHeight - gap,
    }),
  };
}
