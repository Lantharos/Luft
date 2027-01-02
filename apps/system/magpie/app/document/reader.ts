import { after, createEffect, createMemo, createSignal, onCleanup, untrack, windowScale, type Accessor } from "@lantharos/adler";
import { readPage, type Contents, type Item } from "../commands.ts";
import { createColumn, type Size } from "./column.ts";
import { createDrawing, type Wanted } from "./drawing.ts";
import { createFind } from "./find.ts";
import { createSelection } from "./selection.ts";
import type { Area } from "./text.ts";

/** How many pixels a picture of a whole page has at most. Past that, what's in sight is drawn on its own. */
const WHOLE = 12e6;
/** How much is drawn around what's in sight then, in pixels. */
const MORE = 300;
/** How long the pages keep their size before they are drawn for it. */
const RESTS = 90;
/** How close to an edge of the window something may be that was looked for. */
const EDGE = 70;
const NOTHING: Contents = { lines: [], links: [] };

/** Where someone was in the documents they had open. */
const left = new Map<string, number>();

/** A value once it has stayed the same for a moment. */
function settled<T>(value: Accessor<T>, moment: number): Accessor<T> {
  const [kept, keep] = createSignal(untrack(value));
  createEffect(() => {
    const now = value();
    if (now !== untrack(kept)) onCleanup(after(moment, () => keep(() => now)));
  });
  return kept;
}

/** What's in sight of an open document, and what can be done there. */
export function createReader(id: number, { path }: Item, sizes: readonly Size[]) {
  const count = sizes.length;
  const column = createColumn(sizes, Math.min(left.get(path) ?? 0, count - 1));
  const { room, scale, sight, page, corner, pageAt } = column;
  createEffect(() => left.set(path, page()));

  const still = settled(scale, RESTS);
  const sharp = () => still() * windowScale();
  const whole = (page: number): Wanted => {
    const [width, height] = sizes[page]!;
    const scale = Math.min(sharp(), Math.sqrt(WHOLE / (width * height)));
    const all = { x: 0, y: 0, width: Math.round(width * scale), height: Math.round(height * scale) };
    return { key: `page:${page}`, page, scale, seen: all, cut: all };
  };
  /** What is in sight of a page that is larger than a picture of it. */
  function part(page: number): Wanted | null {
    const [width, height] = sizes[page]!;
    if (still() !== scale() || width * height * sharp() ** 2 <= WHOLE) return null;
    const [x, y] = corner(page);
    const along = (from: number, size: number, length: number, more: number) => {
      const begins = Math.max(0, Math.floor(from * windowScale()) - more);
      const ends = Math.min(Math.round(length * sharp()), Math.ceil((from + size) * windowScale()) + more);
      return [begins, ends - begins] as const;
    };
    const cut = (more: number) => {
      const [left, wide] = along(-x, room()[0], width, more);
      const [top, high] = along(-y, room()[1], height, more);
      return { x: left, y: top, width: wide, height: high };
    };
    const seen = cut(0);
    if (seen.width <= 0 || seen.height <= 0) return null;
    return { key: `part:${page}`, page, scale: sharp(), seen, cut: cut(MORE) };
  }
  const shown = createMemo(() => {
    const [first, last] = sight();
    return Array.from({ length: last - first + 1 }, (_, index) => first + index);
  });
  const wanted = createMemo((): Wanted[] => {
    if (!room()[0]) return [];
    const [first, last] = sight();
    const around = [last + 1, first - 1, last + 2].filter((page) => page >= 0 && page < count);
    return [...shown().map(whole), ...shown().flatMap((page) => part(page) ?? []), ...around.map(whole)];
  });
  const drawn = createDrawing(id, wanted);

  const [read, keep] = createSignal<ReadonlyMap<number, Contents>>(new Map());
  const reading = new Map<number, Promise<Contents>>();
  /** What a page says, which is remembered. */
  function contents(page: number): Promise<Contents> {
    let asked = reading.get(page);
    if (!asked) {
      asked = readPage(id, page);
      reading.set(page, asked);
      void asked.then((contents) => keep(new Map(untrack(read)).set(page, contents)));
    }
    return asked;
  }
  createEffect(() => shown().forEach((page) => void contents(page)));
  const textOn = (page: number) => read().get(page) ?? NOTHING;

  /** Scrolls until a part of a page is in sight. */
  function reveal(page: number, [left, top, right, bottom]: Area) {
    const [x, y] = corner(page);
    const [width, height] = room();
    const [above, below] = [y + top * scale(), y + bottom * scale()];
    if (above < EDGE || below > height - EDGE) column.scrollBy(above - height / 3);
    const [before, after] = [x + left * scale(), x + right * scale()];
    if (before < 0 || after > width) column.panBy(width / 2 - (before + after) / 2);
  }
  return {
    ...column,
    count,
    sizes,
    shown,
    drawn,
    textOn,
    selection: createSelection({ count, textOn, contents, pageAt }),
    find: createFind({ id, count, first: () => sight()[0], reveal }),
  };
}

export type Reader = ReturnType<typeof createReader>;
