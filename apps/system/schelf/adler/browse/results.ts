import { after, createEffect, createSignal, onCleanup, untrack, type Accessor } from "@lantharos/adler";
import type { Section } from "../catalog.ts";
import { browse, type Listed } from "../commands.ts";
import { catalogAge } from "../store/data.ts";
import { createKept } from "../store/kept.ts";

const PAGE = 36;
/** How long typing has to rest before the store is asked. */
const REST = 230;

interface Found extends Listed {
  query: string;
  limit: number;
}
const visited = new Map<Section, Found>();

/** What the store has for a page or a search, a bit at a time. A page that was open before is there at once. */
export function createResults(section: Section, query: Accessor<string> = () => "") {
  const before = untrack(query) ? undefined : visited.get(section);
  const [limit, setLimit] = createSignal(before?.limit ?? PAGE);
  const answer = createKept(async (): Promise<Found> => {
    const [text, shown] = [query(), limit()];
    const found = { ...(await browse(section, text, shown)), query: text, limit: shown };
    if (!text) visited.set(section, found);
    return found;
  });
  const [resting, rest] = createSignal(false);
  const load = () => {
    rest(false);
    answer.look();
  };
  createEffect(() => {
    catalogAge();
    limit();
    if (!query()) return untrack(load);
    rest(true);
    onCleanup(after(REST, () => untrack(load)));
  });
  const shown = () => (answer.error() ? undefined : (answer.value() ?? before));
  const waiting = () => resting() || answer.loading();
  return {
    items: () => shown()?.items ?? [],
    /** Whether the answer is to what’s being asked now. */
    current: () => shown()?.query === query(),
    error: () => (waiting() ? undefined : answer.error()?.message),
    waiting,
    hasMore: () => !waiting() && !!shown()?.more,
    more: () => setLimit((shown) => shown + PAGE),
    retry: load,
  };
}
