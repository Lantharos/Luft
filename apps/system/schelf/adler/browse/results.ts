import { after, batch, createEffect, createSignal, onCleanup, untrack, type Accessor } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import type { Item, Section } from "../catalog.ts";
import { catalogAge, type Response } from "../store/data.ts";

const PAGE = 36;
/** How long typing has to rest before the store is asked. */
const REST = 230;

type Reply = Response<Item[]> & { section: string; query: string; more: boolean };
const replies = feed<Reply>("schelf.results");
const visited = new Map<Section, { reply: Reply; limit: number }>();

/** What the store has for a page or a search, a bit at a time. A page that was open before is there at once. */
export function createResults(section: Section, query: Accessor<string> = () => "") {
  const before = untrack(query) ? undefined : visited.get(section);
  const [reply, receive] = createSignal(before?.reply);
  const [limit, setLimit] = createSignal(before?.limit ?? PAGE);
  const [waiting, wait] = createSignal(true);
  const stale = untrack(replies);

  const ask = () => {
    const [text, shown] = [query(), limit()];
    wait(true);
    post("schelf.browse", { section, query: text, limit: shown > PAGE ? shown : undefined });
  };
  createEffect(() => {
    catalogAge();
    limit();
    if (!query()) return ask();
    wait(true);
    onCleanup(after(REST, () => untrack(ask)));
  });
  createEffect(() => {
    const latest = replies();
    if (!latest || latest === stale || latest.section !== section || latest.query !== untrack(query)) return;
    if (!latest.query && !latest.error) visited.set(section, { reply: latest, limit: untrack(limit) });
    batch(() => {
      receive(latest);
      wait(false);
    });
  });
  return {
    items: () => reply()?.data ?? [],
    /** Whether the answer is to what’s being asked now. */
    current: () => reply()?.query === query(),
    error: () => (waiting() ? undefined : reply()?.error),
    waiting,
    hasMore: () => !waiting() && !!reply()?.more,
    more: () => setLimit((shown) => shown + PAGE),
    retry: () => untrack(ask),
  };
}
