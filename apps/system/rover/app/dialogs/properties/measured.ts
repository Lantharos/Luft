import { createSignal, onCleanup } from "@lantharos/adler";
import { measure, stopMeasuring, type Entry, type Measurement } from "../../commands.ts";
import { isPlace } from "../../folder/entries.ts";

/** Whether everything inside these can be added up. */
export const measurable = (entries: Entry[]) => entries.every((entry) => isPlace(entry.uri) && !entry.locked);

/** Adds up everything inside files and folders, and gives what it has so far. */
export function measured(entries: Entry[]) {
  const [totals, show] = createSignal<Measurement | undefined>(undefined);
  const [done, finish] = createSignal(false);
  void measure(
    entries.map((entry) => entry.uri),
    show,
  ).then((all) => {
    if (!all) return;
    show(all);
    finish(true);
  });
  onCleanup(() => void stopMeasuring());
  return { totals, done };
}
