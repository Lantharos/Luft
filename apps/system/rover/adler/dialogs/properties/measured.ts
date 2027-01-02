import { onCleanup } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { isPlace, type Entry } from "../../model.ts";

interface Totals {
  bytes: number;
  files: number;
  folders: number;
  done: boolean;
}

const measurement = feed<[number, Totals]>("rover.measurement");
let serial = 0;

/** Whether everything inside these can be added up. */
export const measurable = (entries: Entry[]) => entries.every((entry) => isPlace(entry.uri) && !entry.locked);

/** Adds up everything inside files and folders, and gives what it has so far. */
export function measured(entries: Entry[]) {
  const token = ++serial;
  post("rover.measure", [token, entries.map((entry) => entry.uri)]);
  onCleanup(() => post("rover.measure", null));
  return () => {
    const result = measurement();
    return result?.[0] === token ? result[1] : undefined;
  };
}
