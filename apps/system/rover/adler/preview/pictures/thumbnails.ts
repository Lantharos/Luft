import { after, createEffect, createSignal, forgetImage, onCleanup, windowShown } from "@lantharos/adler";
import {
  countFolders,
  makePhotos,
  makeThumbnails,
  onCounted,
  onPhotos,
  onSamples,
  onThumbnails,
  sampleFolders,
  type Entry,
  type Sample,
  type Ready,
} from "../../commands.ts";
import { APP_BUNDLES } from "../../files/classify.ts";
import { path } from "../../folder/entries.ts";

type Source = Sample & Partial<Pick<Entry, "trash" | "thumbnail" | "locked" | "directory">>;

/** Has pictures made for what is on screen, a little after it stays there. */
function previews<T>(make: (paths: string[]) => Promise<void>, delay: number) {
  type Slot = { readers: number; modified: number; result: ReturnType<typeof createSignal<T | undefined>> };
  const visible = new Map<string, Slot>();
  let scheduled = false;
  let requested = false;

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    after(delay, () => {
      scheduled = false;
      const paths: string[] = [];
      for (const [file, slot] of visible) {
        if (slot.readers === 0) visible.delete(file);
        else if (windowShown() && slot.result[0]() === undefined) paths.push(file);
      }
      if (paths.length || requested) void make(paths);
      requested = paths.length > 0;
    });
  }

  createEffect(() => {
    windowShown();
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

/** Thumbnails of one size, and the last few thousand of them that came. */
function thumbnails(make: (paths: string[]) => Promise<void>, onMade: typeof onThumbnails) {
  const { read, visible } = previews<string | null>(make, 30);
  const saved = new Map<string, Ready>();
  onMade(({ items }) => {
    for (const item of items) {
      const slot = visible.get(item.path);
      if (!slot || item.modified !== slot.modified) continue;
      if (saved.has(item.path) && item.thumbnail) forgetImage(item.thumbnail);
      if (saved.size >= 4000) saved.delete(saved.keys().next().value!);
      saved.set(item.path, item);
      slot.result[1](item.thumbnail);
    }
  });
  return (file: string, modified: number) => {
    const cached = saved.get(file);
    return read(file, modified, cached?.modified === modified ? cached.thumbnail : undefined);
  };
}

const small = thumbnails(makeThumbnails, onThumbnails);
const large = thumbnails(makePhotos, onPhotos);
const folders = previews<Sample[]>(sampleFolders, 100);
const counts = previews<[number, number] | null>(countFolders, 60);
onSamples(([folder, samples]) => folders.visible.get(folder)?.result[1](samples));
onCounted(([folder, count]) => counts.visible.get(folder)?.result[1](count));

/** How many items a folder shows, and how many more it hides. */
export function folderCount(entry: Entry) {
  const file = path(entry);
  if (file && !entry.locked && !entry.trash) return counts.read(file, entry.timestamp);
}

export function folderSamples(entry: Pick<Entry, "uri" | "timestamp"> & Partial<Entry>) {
  const file = path(entry);
  if (file && !entry.hidden && !entry.locked && !entry.trash) return folders.read(file, entry.timestamp);
}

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

/** A picture of what’s in a file, large enough to fill a photo wall if asked. */
export function thumbnail(entry: Source, photo = false) {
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
  return (photo ? large : small)(file, entry.timestamp);
}
