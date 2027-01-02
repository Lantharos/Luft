import { untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import type { Geometry } from "../board/geometry.ts";

const kept = feed<Record<string, Geometry>>("keyboards.shapes");
let shapes = untrack(kept) ?? {};

/** The shape of keyboard a layout was last shown on. Layouts that are only looked at share one. */
export const shapeOf = (layout: string): Geometry | undefined => shapes[layout];

export function keepShape(layout: string, shape: Geometry) {
  shapes = { ...shapes, [layout]: shape };
  post("keyboards.shapes", shapes);
}
export const VIEWED = "";
