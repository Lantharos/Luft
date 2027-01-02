import { createSignal, forgetImage } from "@lantharos/adler";
import { onChanged, onListed, onTouched, type Entry, type Listed, type Patch } from "../commands.ts";

const [all, update] = createSignal<ReadonlyMap<string, Listed>>(new Map());
const put = (listing: Listed) => update((known) => new Map(known).set(listing.uri, listing));

function patched(entries: Entry[], { gone, added }: Patch) {
  const left = new Set(gone);
  const next = entries.filter(({ uri }) => !left.has(uri));
  for (const [at, entry] of added) next.splice(at, 0, entry);
  return next;
}

onTouched((files) => files.forEach(forgetImage));
onListed(put);
onChanged(({ uri, patch }) => {
  const listing = all().get(uri);
  if (listing) put({ ...listing, entries: patched(listing.entries, patch) });
});

/** What’s in a folder on screen, kept up to date. Missing until it has been read. */
export const listingOf = (uri: string | undefined) => (uri === undefined ? undefined : all().get(uri));

/** Forgets every folder but these. */
export const keepListings = (uris: string[]) =>
  update((known) => new Map([...known].filter(([uri]) => uris.includes(uri))));
