import { copyText, createMemo, createSignal, untrack } from "@lantharos/adler";
import type { Contents } from "../commands.ts";
import { before, covered, lineAt, ordered, spotAt, textOf, wordAt, type Range, type Spot } from "./text.ts";

interface Pages {
  count: number;
  textOn: (page: number) => Contents;
  contents: (page: number) => Promise<Contents>;
  pageAt: (x: number, y: number) => { page: number; x: number; y: number };
}

/** The text of a document someone selected. */
export function createSelection({ count, textOn, contents, pageAt }: Pages) {
  const [range, select] = createSignal<Range | null>(null);
  /** What was pressed first, which the selection grows from in both directions. */
  let pressed: Range | null = null;
  let grow: (spot: Spot) => Range = (spot) => ({ from: spot, to: spot });

  const spot = (x: number, y: number) => {
    const at = pageAt(x, y);
    return spotAt(at.page, textOn(at.page).lines, at.x, at.y);
  };
  const empty = createMemo(() => {
    const selected = range();
    return !selected || before(selected.from, selected.to) === 0;
  });
  return {
    empty,
    /** Whether a point of the stage is on text. */
    onText: (x: number, y: number) => !!spot(x, y)?.on,
    /** Starts at a point of the stage, with a word or a line after two or three clicks. */
    start(x: number, y: number, clicks: number) {
      const at = spot(x, y);
      pressed = null;
      if (!at?.on) return select(null);
      const whole = clicks === 2 ? wordAt : clicks >= 3 ? lineAt : undefined;
      grow = (spot) => (whole ? whole(spot, textOn(spot.page).lines) : { from: spot, to: spot });
      pressed = grow(at);
      select(pressed);
    },
    extend(x: number, y: number) {
      const at = spot(x, y);
      if (!pressed || !at) return;
      const end = grow(at);
      select(before(end.from, pressed.from) < 0 ? { from: end.from, to: pressed.to } : ordered(pressed.from, end.to));
    },
    all: () =>
      select({ from: { page: 0, line: 0, letter: 0 }, to: { page: count, line: 0, letter: 0 } }),
    clear: () => select(null),
    on: (page: number) => {
      const selected = range();
      return selected ? covered(selected, page, textOn(page).lines) : [];
    },
    async copy() {
      const selected = untrack(range);
      if (!selected || untrack(empty)) return;
      const pages = Array.from(
        { length: Math.min(count - 1, selected.to.page) - selected.from.page + 1 },
        (_, index) => selected.from.page + index,
      );
      const read = await Promise.all(pages.map(contents));
      copyText(read.map(({ lines }, index) => textOf(selected, pages[index]!, lines)).join("\n"));
    },
  };
}
