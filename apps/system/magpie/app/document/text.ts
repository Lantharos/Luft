import type { Line } from "../commands.ts";

/** Between two letters of a page: the line, and how many letters of it come before. */
export interface Spot {
  page: number;
  line: number;
  letter: number;
}

export interface Range {
  from: Spot;
  to: Spot;
}

/** A left, top, right and bottom. */
export type Area = readonly [number, number, number, number];

/** How close to a line the pointer is on it, in points. */
const NEAR = 3;
/** How much more being above or below a line counts than being beside it. */
const ASIDE = 3;

export const before = (a: Spot, b: Spot) =>
  a.page - b.page || a.line - b.line || a.letter - b.letter;

/** From the earlier one to the later one. */
export const ordered = (a: Spot, b: Spot): Range => (before(a, b) <= 0 ? { from: a, to: b } : { from: b, to: a });

const around = (boxes: readonly Area[]): Area => [
  Math.min(...boxes.map(([left]) => left)),
  Math.min(...boxes.map(([, top]) => top)),
  Math.max(...boxes.map(([, , right]) => right)),
  Math.max(...boxes.map(([, , , bottom]) => bottom)),
];

const areas = new WeakMap<Line, Area>();
function areaOf(line: Line): Area {
  let area = areas.get(line);
  if (!area) areas.set(line, (area = around(line.boxes)));
  return area;
}

const outside = (at: number, from: number, to: number) => Math.max(from - at, 0, at - to);

/** The place between letters that's closest to a point of a page, and whether that is on the text. */
export function spotAt(page: number, lines: readonly Line[], x: number, y: number): (Spot & { on: boolean }) | null {
  let nearest = Infinity;
  let line = -1;
  lines.forEach((each, index) => {
    const [left, top, right, bottom] = areaOf(each);
    const away = outside(x, left, right) + outside(y, top, bottom) * ASIDE;
    if (away < nearest) [nearest, line] = [away, index];
  });
  if (line < 0) return null;
  const after = lines[line]!.boxes.findIndex(([left, , right]) => x < (left + right) / 2);
  return { page, line, letter: after < 0 ? lines[line]!.boxes.length : after, on: nearest <= NEAR };
}

const isLetter = (letter: string | undefined) => !!letter && /[\p{L}\p{N}\p{M}_'’-]/u.test(letter);

/** The word a spot is in. */
export function wordAt({ page, line, letter }: Spot, lines: readonly Line[]): Range {
  const letters = [...lines[line]!.text];
  let [from, to] = [letter, letter];
  while (isLetter(letters[from - 1])) from--;
  while (isLetter(letters[to])) to++;
  return { from: { page, line, letter: from }, to: { page, line, letter: to } };
}

export const lineAt = ({ page, line }: Spot, lines: readonly Line[]): Range => ({
  from: { page, line, letter: 0 },
  to: { page, line, letter: lines[line]!.boxes.length },
});

/** What a range takes of each line of a page. */
function pieces({ from, to }: Range, page: number, lines: readonly Line[]) {
  if (page < from.page || page > to.page) return [];
  const first = page === from.page ? from.line : 0;
  const last = page === to.page ? to.line : lines.length - 1;
  return lines.slice(first, last + 1).map((line, index) => {
    const at = first + index;
    return {
      line,
      start: page === from.page && at === from.line ? from.letter : 0,
      end: page === to.page && at === to.line ? to.letter : line.boxes.length,
    };
  });
}

/** What a range covers of a page. */
export const covered = (range: Range, page: number, lines: readonly Line[]): Area[] =>
  pieces(range, page, lines)
    .filter(({ start, end }) => end > start)
    .map(({ line, start, end }) => around(line.boxes.slice(start, end)));

export const textOf = (range: Range, page: number, lines: readonly Line[]): string =>
  pieces(range, page, lines)
    .map(({ line, start, end }) => [...line.text].slice(start, end).join("").trimEnd())
    .join("\n");
