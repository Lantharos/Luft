import { createEffect, createSignal, forgetImage, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import type { Entry } from "../model.ts";

export type Problem = { kind: "denied" | "missing" } | { kind: "locked" | "disconnected" | "other"; message: string };

interface Listing {
  uri: string;
  entries: Entry[];
  error?: Problem;
}

interface Patch {
  gone: string[];
  /** What’s new or different, with its place among the rest. */
  added: [number, Entry][];
}

function patched(entries: Entry[], { gone, added }: Patch) {
  const left = new Set(gone);
  const next = entries.filter(({ uri }) => !left.has(uri));
  for (const [at, entry] of added) next.splice(at, 0, entry);
  return next;
}

/** What’s in the folders on screen, kept up to date. */
export function createListings() {
  const listed = feed<Listing>("folder.listed");
  const changed = feed<[string, Patch]>("folder.changed");
  const touched = feed<string[]>("invalidated");
  const [all, update] = createSignal<ReadonlyMap<string, Listing>>(new Map());
  const put = (listing: Listing) => update(new Map(all()).set(listing.uri, listing));
  createEffect(() => touched()?.forEach(forgetImage));
  createEffect(() => {
    const listing = listed();
    if (listing) untrack(() => put(listing));
  });
  createEffect(() => {
    const change = changed();
    if (!change) return;
    untrack(() => {
      const listing = all().get(change[0]);
      if (listing) put({ ...listing, entries: patched(listing.entries, change[1]) });
    });
  });
  return {
    of: (uri: string | undefined) => (uri === undefined ? undefined : all().get(uri)),
    /** Forgets every folder but these. */
    keep: (uris: string[]) => update(new Map([...all()].filter(([uri]) => uris.includes(uri)))),
  };
}

export type Listings = ReturnType<typeof createListings>;
