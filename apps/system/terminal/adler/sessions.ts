import { createMemo, type Accessor } from "@lantharos/adler";
import { statuses, type Entry } from "./commands.ts";

/** One part of what a terminal says about itself, which only changes when that part does. */
export function status<Part extends keyof Entry>(id: number, part: Part): Accessor<Entry[Part] | undefined> {
  const text = createMemo(() => JSON.stringify(statuses()[id]?.[part]));
  return createMemo(() => {
    const json = text();
    return json === undefined ? undefined : JSON.parse(json);
  });
}

/** The terminals whose shell is gone. */
export const ended = () =>
  Object.entries(statuses())
    .filter(([, status]) => status!.ended)
    .map(([id]) => Number(id));
