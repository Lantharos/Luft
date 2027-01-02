import { batch, createEffect, createMemo, createSignal, untrack, type Accessor } from "@lantharos/adler";
import { localized } from "@lantharos/kontur";
import { onFolder, readFolder, type Item, type Listing } from "../commands.ts";
import { groupOf, parent } from "./kinds.ts";

type Items = Accessor<readonly Item[]>;

const none: Items = () => [];
const collator = localized((_, language) => new Intl.Collator(language, { numeric: true, sensitivity: "base" }));
const sorted = <T extends { name: string }>(entries: T[]) =>
  entries.toSorted((a, b) => collator().compare(a.name, b.name));

const [listing, setListing] = createSignal<Listing | null>(null);
const [folder, setFolder] = createSignal<string | null>(null);
const [current, setCurrent] = createSignal<Item | null>(null);
const [among, setAmong] = createSignal<Items>(none);
const [fromFile, setFromFile] = createSignal(false);
/** What was open last, which the library comes back to. */
const [last, leave] = createSignal<Item | null>(null);
const [refused, refuse] = createSignal<string | null>(null);

/** What's in the folder that was read last. */
const items = createMemo(() => sorted(listing()?.items ?? []));

/** The file that's open. */
export const open = current;
export const seen = last;
/** The folder someone looks through in the library. */
export const browsed = folder;
export const folderItems = items;
export const folders = createMemo(() => sorted(listing()?.folders ?? []));
/** Whether the window is there for a file, without the library behind it. */
export const standalone = fromFile;
/** A path that holds nothing to look at. */
export const unopenable = refused;

export const group = createMemo(() => {
  const item = current();
  return item && groupOf(item.kind);
});
/** What comes before and after the open file, and the file itself. */
export const siblings = createMemo(() => among()().filter((item) => groupOf(item.kind) === group()));
export const position = createMemo(() => {
  const path = current()?.path;
  return siblings().findIndex((item) => item.path === path);
});
export const hasPrevious = () => position() > 0;
export const hasNext = () => position() >= 0 && position() < siblings().length - 1;

/** Opens a file out of a list, which going back and forth then follows. */
export const view = (item: Item, list: Items) =>
  batch(() => {
    refuse(null);
    setAmong(() => list);
    setCurrent(item);
  });

/** Goes to another of the siblings. */
export const select = (item: Item) => setCurrent(item);

export function step(by: 1 | -1, around = false): boolean {
  const all = siblings();
  const at = position() + by;
  const next = all[around ? (at + all.length) % all.length : at];
  if (next) setCurrent(next);
  return !!next;
}

/** Leaves the open file for the library. */
export const close = () =>
  batch(() => {
    leave(untrack(current));
    setCurrent(null);
    setFromFile(false);
    refuse(null);
  });

const read = (path: string) => readFolder(path).catch(() => null);

/** Shows a folder in the library, or its sections again. */
export async function browse(path: string | null) {
  const found = path && (await read(path));
  if (found === null && path) return refuse(path);
  batch(() => {
    close();
    setFolder(path);
    if (found) setListing(found);
  });
}

/** Opens a file with the ones around it, or a folder. */
export async function openPath(path: string, alone: boolean) {
  const found = await read(path);
  const item = found?.items.find((item) => item.path === path);
  if (!found || !item) return found?.folder === path ? browse(path) : refuse(path);
  batch(() => {
    setListing(found);
    setFromFile(alone);
    view(item, items);
  });
}

onFolder((changed) => {
  if (changed.folder === untrack(listing)?.folder) setListing(changed);
});

/** Stays at a file as it changes, and goes to the next one once it's gone. */
export function followFiles() {
  let last = 0;
  createEffect(() => {
    const all = siblings();
    const shown = current();
    const at = position();
    if (!shown) return;
    if (at >= 0) {
      last = at;
      if (all[at] !== shown) setCurrent(all[at]!);
      return;
    }
    const next = all[Math.min(last, all.length - 1)];
    if (next || !untrack(standalone)) setCurrent(next ?? null);
  });
}

/** What the desktop brings the window back with. */
export interface Kept {
  file: string | null;
  folder: string | null;
  alone: boolean;
}

/** What plays by itself doesn't start again on its own. */
const still = (item: Item | null) => (item && item.kind !== "audio" && item.kind !== "video" ? item.path : null);

export const kept = (): Kept => ({ file: still(current()), folder: folder(), alone: fromFile() });

export async function bringBack({ file, folder, alone }: Kept) {
  if (folder) await browse(folder);
  if (file) await openPath(file, alone);
}

/** The folder a file dialog starts in. */
export const nearby = () => {
  const item = current();
  return item ? parent(item.path) : (folder() ?? undefined);
};
