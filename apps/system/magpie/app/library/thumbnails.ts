import { after, createEffect, createSignal, forgetImage, onCleanup, windowShown } from "@lantharos/adler";
import { makePhotos, makeThumbnails, onPhotos, onThumbnails, type Item, type Ready } from "../commands.ts";

/** How long something has to stay on screen to have a picture made. */
const DELAY = 30;
const REMEMBERED = 4000;

/** What a file looks like: undefined while that isn't known, and null when it can't be told. */
type Look = string | null | undefined;
interface Slot {
  readers: number;
  modified: number;
  look: ReturnType<typeof createSignal<Look>>;
}

/** Has pictures of one size made for what's on screen, and keeps the last few thousand. */
function thumbnails(make: (paths: string[]) => Promise<void>, onMade: typeof onThumbnails) {
  const visible = new Map<string, Slot>();
  const known = new Map<string, Ready>();
  let scheduled = false;
  let asked = false;

  function ask() {
    scheduled = false;
    const wanted: string[] = [];
    for (const [path, slot] of visible) {
      if (!slot.readers) visible.delete(path);
      else if (windowShown() && slot.look[0]() === undefined) wanted.push(path);
    }
    if (wanted.length || asked) void make(wanted);
    asked = wanted.length > 0;
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    after(DELAY, ask);
  }
  createEffect(() => {
    windowShown();
    if (visible.size) schedule();
  });
  onMade(({ items }) => {
    for (const item of items) {
      const slot = visible.get(item.path);
      if (slot?.modified !== item.modified) continue;
      if (known.has(item.path) && item.thumbnail) forgetImage(item.thumbnail);
      if (known.size >= REMEMBERED) known.delete(known.keys().next().value!);
      known.set(item.path, item);
      slot.look[1](item.thumbnail);
    }
  });
  return ({ path, modified: exact }: Pick<Item, "path" | "modified">) => {
    const modified = Math.floor(exact / 1000);
    let slot = visible.get(path);
    if (slot?.modified !== modified) {
      const before = known.get(path);
      const look = createSignal<Look>(before?.modified === modified ? before.thumbnail : undefined);
      visible.set(path, (slot = { readers: 0, modified, look }));
      schedule();
    }
    const held = slot;
    held.readers++;
    onCleanup(() => --held.readers || schedule());
    return held.look[0];
  };
}

/** A small picture of a file, as large as a tile. */
export const thumbnail = thumbnails(makeThumbnails, onThumbnails);
/** A picture of a file that stays sharp when it's shown large. */
export const largeThumbnail = thumbnails(makePhotos, onPhotos);
