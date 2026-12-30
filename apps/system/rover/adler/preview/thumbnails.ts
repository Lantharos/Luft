import { after, createEffect, createSignal, displaysOn, feed, forgetImage, onCleanup, post } from "@lantharos/adler";
import { APP_BUNDLES } from "../files/classify";
import { path } from "../connections/state";
import type { Entry } from "../model";

type Item = { path: string; modified: number; thumbnail: string | null };
export type Sample = Pick<Entry, "uri" | "timestamp" | "name" | "mimeType">;
type Source = Sample & Partial<Pick<Entry, "trash" | "thumbnail" | "locked" | "directory">>;

function previews<T>(action: string, delay: number) {
  type Slot = { readers: number; modified: number; result: ReturnType<typeof createSignal<T | undefined>> };
  const visible = new Map<string, Slot>();
  let scheduled = false;
  let requested = false;

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    after(delay, () => {
      scheduled = false;
      const paths = [];
      for (const [file, slot] of visible) {
        if (slot.readers === 0) visible.delete(file);
        else if (displaysOn() && slot.result[0]() === undefined) paths.push(file);
      }
      if (paths.length || requested) post("rover.preview", { action, paths });
      requested = paths.length > 0;
    });
  }

  createEffect(() => {
    displaysOn();
    if (visible.size) schedule();
  });

  function read(file: string, modified: number, cached?: T) {
    let slot = visible.get(file);
    if (!slot || modified !== slot.modified) {
      slot = { readers: 0, modified, result: createSignal<T | undefined>(cached) };
      visible.set(file, slot);
      schedule();
    }
    const current = slot;
    current.readers++;
    onCleanup(() => {
      if (--current.readers === 0) schedule();
    });
    return current.result[0];
  }
  return { read, visible };
}

const files = previews<string | null>("thumbnails", 30);
const folders = previews<Sample[]>("folders", 100);
const counts = previews<[number, number] | null>("counts", 60);
const batch = feed<{ items: Item[] }>("preview.thumbnails");
const samples = feed<[string, Sample[]]>("preview.folder");
const counted = feed<[string, [number, number] | null]>("preview.count");
const saved = new Map<string, Item>();

createEffect(() => {
  const result = samples();
  if (result) folders.visible.get(result[0])?.result[1](result[1]);
});

createEffect(() => {
  const result = counted();
  if (result) counts.visible.get(result[0])?.result[1](result[1]);
});

/** How many items a folder shows, and how many more it hides. */
export function folderCount(entry: Entry) {
  const file = path(entry);
  if (file && !entry.locked && !entry.trash) return counts.read(file, entry.timestamp);
}

export function folderSamples(entry: Entry) {
  const file = path(entry);
  if (file && !entry.hidden && !entry.locked && !entry.trash && !entry.look?.icon)
    return folders.read(file, entry.timestamp);
}

createEffect(() => {
  for (const item of batch()?.items ?? []) {
    const slot = files.visible.get(item.path);
    if (slot && item.modified === slot.modified) {
      if (saved.has(item.path) && item.thumbnail) forgetImage(item.thumbnail);
      if (saved.size >= 4000) saved.delete(saved.keys().next().value!);
      saved.set(item.path, item);
      slot.result[1](item.thumbnail);
    }
  }
});

export function office(entry: Sample) {
  return /\.(doc[mx]|ppt[mx]|ppsx|xls[mx]|od[tps])$/i.test(entry.name);
}

export function formatted(entry: Sample) {
  return entry.mimeType === "text/markdown" || /\.(md|mdx|markdown|html?|xhtml)$/i.test(entry.name);
}

export function documentPage(entry: Sample) {
  return office(entry) || formatted(entry);
}

export function embedded(entry: Sample) {
  return /\.(easel|psd|psb|kra|ora|odg|pages|key|numbers)$/i.test(entry.name);
}

export function sourceUri(entry: Source) {
  return entry.trash?.uri ?? entry.uri;
}

export function thumbnail(entry: Source) {
  if (entry.directory || entry.locked) return;
  const mime = entry.mimeType ?? "";
  if (entry.thumbnail && (mime === "image/svg+xml" || !sourceUri(entry).startsWith("file:")))
    return () => entry.thumbnail;
  if (!(
    documentPage(entry) ||
    embedded(entry) ||
    mime === "application/pdf" ||
    /^(image|video|audio)\//.test(mime) ||
    APP_BUNDLES.has(mime)
  ))
    return;
  const file = path({ uri: sourceUri(entry) });
  if (!file) return;
  const cached = saved.get(file);
  return files.read(file, entry.timestamp, cached?.modified === entry.timestamp ? cached.thumbnail : undefined);
}
