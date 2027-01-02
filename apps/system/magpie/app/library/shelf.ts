import { after, batch, createSignal, untrack } from "@lantharos/adler";
import { onLibraryChanged, scan, type Found, type Section } from "../commands.ts";

/** How often the first look through a section shows what it found so far. */
const SHOWS = 120;

interface Shelf<T> {
  items: () => readonly T[];
  /** Whether everything was found. */
  complete: () => boolean;
}

/**
 * Everything in a section of the library, which is looked through once someone reads it and again when its folders
 * change.
 */
export function shelf<T>(section: Section, of: (found: Found) => T[] | undefined, order: (a: T, b: T) => number): Shelf<T> {
  const [items, show] = createSignal<readonly T[]>([]);
  const [complete, finish] = createSignal(false);
  let started = false;
  let reading = false;
  /** Whether the folders changed since they were last looked through. */
  let stale = false;

  async function read() {
    started = reading = true;
    stale = false;
    const found: T[] = [];
    let waiting: (() => void) | undefined;
    await scan(section, (batch) => {
      found.push(...of(batch)!);
      if (!untrack(complete))
        waiting ??= after(SHOWS, () => {
          waiting = undefined;
          show(found.toSorted(order));
        });
    });
    waiting?.();
    batch(() => {
      show(found.toSorted(order));
      finish(true);
    });
    reading = false;
    if (stale) void read();
  }
  onLibraryChanged((changed) => {
    if (changed !== section || !started) return;
    if (reading) stale = true;
    else void read();
  });
  const wanted = <R>(value: () => R) => {
    return () => {
      if (!started) void read();
      return value();
    };
  };
  return { items: wanted(items), complete: wanted(complete) };
}
