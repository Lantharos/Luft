import type { Limits } from "../editor/limits.ts";
import type { Span } from "../commands.ts";
import { alignDown, end, MiB } from "../editor/model.ts";

/** What of a partition is held: one of its ends, or all of it. */
export type Grip = "start" | "end" | "move";

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Where a partition ends up when it’s dragged this far, in bytes. */
export function moved(grip: Grip, part: Span, limits: Limits, by: number): Span {
  const delta = Math.round(by / MiB) * MiB;
  const stop = end(part);
  if (grip === "end") {
    const most = Math.min(limits.largest, limits.after - part.offset);
    return { offset: part.offset, size: clamp(part.size + delta, limits.smallest, most) };
  }
  if (grip === "start") {
    const first = Math.max(limits.before, stop - limits.largest);
    const offset = clamp(part.offset + delta, first, stop - limits.smallest);
    return { offset, size: alignDown(stop - offset) };
  }
  return { offset: clamp(part.offset + delta, limits.before, limits.after - part.size), size: part.size };
}
