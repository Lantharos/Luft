import { after, batch, createEffect, createSignal, onCleanup, untrack, type Accessor } from "@lantharos/adler";
import { findInDocument } from "../commands.ts";
import type { Area } from "./text.ts";

/** How long someone pauses while typing before it is searched for. */
const PAUSE = 120;

interface Found {
  page: number;
  areas: readonly Area[];
}

interface Pages {
  id: number;
  count: number;
  first: Accessor<number>;
  reveal: (page: number, area: Area) => void;
}

/** Words that are searched for in a document, and where they are. */
export function createFind({ id, count, first, reveal }: Pages) {
  const [open, show] = createSignal(false);
  const [words, search] = createSignal("");
  const [found, setFound] = createSignal<readonly Found[]>([]);
  const [current, setCurrent] = createSignal(-1);
  const [searched, finish] = createSignal(false);

  function goTo(index: number) {
    setCurrent(index);
    const at = untrack(found)[index];
    if (at) reveal(at.page, at.areas[0]!);
  }
  createEffect(() => {
    const wanted = open() ? words().trim() : "";
    const from = untrack(first);
    let ended = false;
    batch(() => {
      setFound([]);
      setCurrent(-1);
      finish(false);
    });
    onCleanup(() => (ended = true));
    if (!wanted) return;
    const stop = after(PAUSE, async () => {
      await findInDocument(id, wanted, count, ([page, matches]) => {
        if (ended) return;
        const earlier = untrack(found);
        batch(() => {
          setFound([...earlier, ...matches.map((areas) => ({ page, areas }))]);
          if (untrack(current) < 0 && page >= from) goTo(earlier.length);
        });
      });
      if (ended) return;
      batch(() => {
        finish(true);
        if (untrack(current) < 0 && untrack(found).length) goTo(0);
      });
    });
    onCleanup(stop);
  });
  return {
    open,
    start: () => show(true),
    stop: () => show(false),
    words,
    search,
    total: () => found().length,
    current,
    /** Whether the whole document was searched. */
    searched,
    step: (by: 1 | -1) => {
      const total = found().length;
      if (total) goTo((current() + by + total) % total);
    },
    /** Where the words are on a page, and whether that is the place someone is at. */
    on: (page: number) =>
      found()
        .map(({ page, areas }, index) => ({ page, areas, current: index === current() }))
        .filter((found) => found.page === page),
  };
}

export type Find = ReturnType<typeof createFind>;
