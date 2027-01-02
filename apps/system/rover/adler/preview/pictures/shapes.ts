import { createEffect, createMemo, createSignal, untrack, type Accessor } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { path } from "../../connections/state.tsx";
import type { Entry } from "../../model.ts";

type Size = [width: number, height: number] | null;

/** Pictures smaller than this look better at their own size. */
const SMALLEST = 96;
const CELL = 0.92;
const VIDEO = 16 / 9;
const PHOTO = 3 / 2;
/** About as many as a window shows before scrolling. */
const FIRST = 40;

const found = feed<[string, Size][]>("preview.shapes");
const known = new Map<string, { modified: number; size?: Size }>();
const [version, change] = createSignal(0);
createEffect(() => {
  for (const [file, size] of found() ?? []) {
    const picture = known.get(file);
    if (picture) picture.size = size;
  }
  untrack(() => change(version() + 1));
});

export const isPhoto = ({ directory, locked, mimeType }: Entry) =>
  !directory && !locked && !!mimeType && /^(image|video)\//.test(mimeType);

function size(entry: Entry): Size | undefined {
  if (!entry.mimeType!.startsWith("image/")) return null;
  const picture = known.get(path(entry));
  return picture?.modified === entry.timestamp ? picture.size : undefined;
}

const tiny = (entry: Entry) => {
  version();
  const measured = size(entry);
  return !!measured && Math.max(...measured) < SMALLEST;
};

/** Whether a file is a picture or film big enough to fill a place on the wall. */
export const fills = (entry: Entry) => isPhoto(entry) && !tiny(entry);

/** The shape a file takes on the wall. Folders keep to the columns above it. */
export function shape(entry: Entry): number | null {
  if (entry.directory) return null;
  if (!fills(entry)) return CELL;
  const measured = size(entry);
  if (measured) return measured[0] / measured[1];
  return entry.mimeType!.startsWith("video/") ? VIDEO : PHOTO;
}

/** Finds out the shapes of a folder’s pictures. True once the first ones are in. */
export function measure(entries: Accessor<readonly Entry[]>): Accessor<boolean> {
  const pictures = createMemo(() =>
    entries().filter((entry) => isPhoto(entry) && entry.mimeType!.startsWith("image/") && path(entry)),
  );
  createEffect(() => {
    const files = pictures()
      .filter((entry) => untrack(() => size(entry)) === undefined)
      .map((entry) => {
        const file = path(entry);
        known.set(file, { modified: entry.timestamp });
        return file;
      });
    if (files.length) post("rover.preview", { action: "shapes", paths: files });
  });
  return createMemo(() => {
    version();
    return pictures()
      .slice(0, FIRST)
      .every((entry) => size(entry) !== undefined);
  });
}
