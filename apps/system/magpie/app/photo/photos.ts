import {
  after,
  batch,
  createEffect,
  createSignal,
  onCleanup,
  untrack,
  windowScale,
  windowShown,
  type Accessor,
} from "@lantharos/adler";
import { closePhoto, drawPhoto, movePhoto, openPhoto, type Item, type Photo } from "../commands.ts";

/** How long the photo before stays while the next one is read. */
const PATIENCE = 120;
/** How long a photo is looked at before the ones beside it are read. */
const LINGER = 250;
const SETTLES = 160;

/** A photo that was read, or is being read. */
export interface Opened {
  id: number;
  item: Item;
  /** Undefined while it's read, and null when that didn't work. */
  photo: Accessor<Photo | null | undefined>;
}

let last = 0;
const opened = new Map<string, Opened>();
const keyOf = (item: Item) => `${item.path}\n${item.modified}`;

function read(item: Item, longest: number): Opened {
  const known = opened.get(keyOf(item));
  if (known) return known;
  const id = ++last;
  const [photo, show] = createSignal<Photo | null | undefined>(undefined);
  const entry = { id, item, photo };
  opened.set(keyOf(item), entry);
  openPhoto(id, item.path, longest).then(
    (photo) => photo && show(photo),
    () => show(null),
  );
  return entry;
}

function keep(items: Item[]) {
  const kept = new Set(items.map(keyOf));
  for (const [key, { id }] of opened) {
    if (kept.has(key)) continue;
    opened.delete(key);
    void closePhoto(id);
  }
}

/**
 * Reads the photo that's looked at, and the ones beside it a moment later. Gives what to show, which stays with the
 * photo before for a moment.
 */
export function createPhoto(current: Accessor<Item>, beside: Accessor<Item[]>, longest: Accessor<number>) {
  const [shown, show] = createSignal<Opened | null>(null);
  const pixels = () => untrack(longest) * untrack(windowScale);
  createEffect(() => {
    const item = current();
    const near = beside();
    const entry = read(item, pixels());
    const before = untrack(shown)?.item;
    keep([item, ...near, ...(before ? [before] : [])]);
    const reveal = () =>
      batch(() => {
        show(entry);
        keep([item, ...near]);
      });
    createEffect(() => {
      if (entry.photo() !== undefined) reveal();
      else onCleanup(after(PATIENCE, reveal));
    });
    onCleanup(after(LINGER, () => near.forEach((item) => read(item, pixels()))));
  });
  onCleanup(() => keep([]));
  return shown;
}

/** Lets an animation move for as long as it can be seen. */
export function animate({ id, photo }: Opened) {
  createEffect(() => {
    if (photo()?.moving) void movePhoto(id, windowShown());
  });
  onCleanup(() => untrack(photo)?.moving && void movePhoto(id, false));
}

/** Draws what has no pixels of its own again, as sharp as the screen can show it. */
export function redraw({ id, photo }: Opened, longest: Accessor<number>) {
  let drawn = 0;
  createEffect(() => {
    if (!photo()?.drawing) return;
    const wanted = Math.round(longest() * windowScale());
    drawn ||= wanted;
    if (wanted !== drawn)
      onCleanup(
        after(SETTLES, () => {
          drawn = wanted;
          void drawPhoto(id, wanted);
        }),
      );
  });
}
