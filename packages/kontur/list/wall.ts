import type { Band } from "./grid.ts";

const NARROWEST = 0.45;
const WIDEST = 3;
/** How much taller than asked the last row may grow to reach the edge. */
const STRETCH = 1.2;

interface Pictures {
  start: number;
  count: number;
  top: number;
  width: number;
  /** How tall rows are about. */
  height: number;
  gap: number;
  ratio: (index: number) => number;
}

/** Pictures in their own shapes, in rows that reach both edges. */
export function wall({ start, count, top, width, height, gap, ratio }: Pictures): Band {
  const ratios = Array.from({ length: count }, (_, item) => Math.max(NARROWEST, Math.min(WIDEST, ratio(start + item))));
  const lefts = new Float64Array(count);
  const widths = new Float64Array(count);
  const rowOf = new Uint32Array(count);
  const firsts = [0];
  const tops = [top];

  function close(from: number, to: number, tall: number) {
    let left = 0;
    for (let item = from; item < to; item++) {
      rowOf[item] = firsts.length - 1;
      lefts[item] = left;
      widths[item] = ratios[item]! * tall;
      left += widths[item]! + gap;
    }
    firsts.push(to);
    tops.push(tops.at(-1)! + tall + gap);
  }

  let from = 0;
  let total = 0;
  const filling = (items: number, ratio: number) => Math.max(1, width - gap * (items - 1)) / ratio;
  for (let item = 0; item < count; item++) {
    const tall = filling(item - from + 1, total + ratios[item]!);
    if (tall > height) {
      total += ratios[item]!;
      continue;
    }
    if (item > from && filling(item - from, total) - height < height - tall) {
      close(from, item, filling(item - from, total));
      from = item--;
    } else {
      close(from, item + 1, tall);
      from = item + 1;
    }
    total = 0;
  }
  if (from < count) {
    const tall = filling(count - from, total);
    close(from, count, tall <= height * STRETCH ? tall : height);
  }

  const rows = firsts.length - 1;
  function rowAt(y: number) {
    let low = 0;
    let high = rows - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (tops[middle]! <= y) low = middle;
      else high = middle - 1;
    }
    return low;
  }
  return {
    start,
    count,
    top,
    rows,
    bottom: tops[rows]!,
    rowAt,
    rowOf: (index) => rowOf[index - start]!,
    row: (row) => [start + firsts[row]!, start + firsts[row + 1]!],
    box: (index) => {
      const item = index - start;
      const row = rowOf[item]!;
      return { left: lefts[item]!, top: tops[row]!, width: widths[item]!, height: tops[row + 1]! - tops[row]! - gap };
    },
  };
}
