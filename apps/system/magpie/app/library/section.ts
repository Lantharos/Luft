import { createMemo, createRoot, createSignal, untrack, type Accessor } from "@lantharos/adler";
import type { Section } from "../commands.ts";

const [shown, show] = createSignal<Section>("pictures");
const [wanted, search] = createSignal("");

/** The part of the library that's shown. */
export const section = shown;
export const goTo = show;
/** What's searched for in the library. */
export const query = wanted;
export const setQuery = search;

/** Whether something is what someone searches for, by any of the words it's known by. */
export function matches(...words: (string | null | undefined)[]) {
  const wanted = query().trim().toLocaleLowerCase();
  return !wanted || words.some((word) => word?.toLocaleLowerCase().includes(wanted));
}

/** A memo that stays once something read it, whoever that was. */
export function lasting<T>(work: () => T): Accessor<T> {
  let memo: Accessor<T> | undefined;
  return () => {
    if (!memo) untrack(() => createRoot(() => (memo = createMemo(work))));
    return memo!();
  };
}
