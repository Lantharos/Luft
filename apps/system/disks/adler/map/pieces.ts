import { createMemo } from "@lantharos/adler";
import { isLocked, segmentKey, segmentName, usedShare } from "../format.ts";
import type { Span } from "../commands.ts";
import { gaps, type Part } from "../editor/model.ts";
import { layout } from "../editor/plan.ts";
import { drive, editing, isEncrypted, segment } from "../state/drives.ts";

/** One stretch of the drive, as it is or as it’s planned. */
export interface Piece extends Span {
  key: string;
  /** Left out for free space. */
  name: string | null;
  used: number | null;
  encrypted: boolean;
  locked: boolean;
  part: Part | null;
}

const empty = { name: null, used: null, encrypted: false, locked: false, part: null };

const planned = (part: Part): Piece => ({
  key: part.key,
  offset: part.offset,
  size: part.size,
  name: part.title,
  used: part.used === null || part.replaced ? null : part.used / part.size,
  encrypted: part.encrypted,
  locked: part.locked,
  part,
});

export const pieces = createMemo<Piece[]>(() => {
  const plan = editing() && layout();
  if (plan)
    return [
      ...plan.parts.map(planned),
      ...gaps(plan).map((gap) => ({ ...empty, ...gap, key: `free:${gap.offset}` })),
    ].sort((a, b) => a.offset - b.offset);
  return (drive()?.segments ?? []).map((each) => ({
    ...empty,
    key: segmentKey(each),
    offset: each.offset,
    size: each.size,
    ...(each.kind === "volume" && {
      name: segmentName(each),
      used: usedShare(each),
      encrypted: isEncrypted(each),
      locked: isLocked(each),
    }),
  }));
});

let last: Piece | null = null;

/** The piece that’s looked at or changed, or whatever has taken its place. */
export const current = createMemo(() => {
  const all = pieces();
  const middle = last ? last.offset + last.size / 2 : 0;
  last =
    all.find(({ key }) => key === segment()) ??
    all.find(({ offset, size }) => offset <= middle && middle < offset + size) ??
    null;
  return last;
});
