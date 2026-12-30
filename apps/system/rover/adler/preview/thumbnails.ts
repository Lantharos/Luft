import { after, createEffect, createSignal, displaysOn, feed, forgetImage, onCleanup, post } from "@lantharos/adler";
import { APP_BUNDLES } from "../../src/lib/utils/classify";
import { path } from "../connections/state";
import type { Entry } from "../model";

type Item = { path: string; modified: number; thumbnail: string | null };
type Slot = { readers: number; modified: number; result: ReturnType<typeof createSignal<string | null | undefined>> };

const batch = feed<{ items: Item[] }>("preview.thumbnails");
const visible = new Map<string, Slot>();
const saved = new Map<string, Item>();
let scheduled = false;
let requested = false;

function schedule() {
  if (scheduled) return;
  scheduled = true;
  after(30, () => {
    scheduled = false;
    const paths = [];
    for (const [path, slot] of visible) {
      if (slot.readers === 0) visible.delete(path);
      else if (displaysOn() && slot.result[0]() === undefined) paths.push(path);
    }
    if (paths.length || requested) post("rover.preview", { action: "thumbnails", paths });
    requested = paths.length > 0;
  });
}

createEffect(() => {
  displaysOn();
  if (visible.size) schedule();
});

createEffect(() => {
  for (const item of batch()?.items ?? []) {
    const slot = visible.get(item.path);
    if (slot && item.modified === slot.modified) {
      if (saved.has(item.path) && item.thumbnail) forgetImage(item.thumbnail);
      if (saved.size >= 4000) saved.delete(saved.keys().next().value!);
      saved.set(item.path, item);
      slot.result[1](item.thumbnail);
    }
  }
});

export function embedded(entry: Entry) {
  return /\.(easel|psd|psb|kra|ora|od[gtps]|docx|xlsx|pptx|pages|key|numbers)$/i.test(entry.name);
}

export function sourceUri(entry: Entry) {
  return entry.trash?.uri ?? entry.uri;
}

export function thumbnail(entry: Entry) {
  if (entry.directory || entry.locked) return;
  const mime = entry.mimeType ?? "";
  if (entry.thumbnail && (mime === "image/svg+xml" || !sourceUri(entry).startsWith("file:")))
    return () => entry.thumbnail;
  if (!(embedded(entry) || mime === "application/pdf" || /^(image|video|audio)\//.test(mime) || APP_BUNDLES.has(mime)))
    return;
  const file = path({ uri: sourceUri(entry) });
  if (!file) return;
  let slot = visible.get(file);
  if (!slot || entry.timestamp !== slot.modified) {
    const cached = saved.get(file);
    const ready = cached?.modified === entry.timestamp ? cached.thumbnail : undefined;
    slot = { readers: 0, modified: entry.timestamp, result: createSignal(ready) };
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
