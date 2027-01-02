import { untrack } from "@lantharos/adler";
import { shapes, type Geometry } from "../commands.ts";

/** The shape of keyboard a layout was last shown on. Layouts that are only looked at share one. */
export const shapeOf = (layout: string): Geometry | undefined => untrack(shapes)[layout];
export const VIEWED = "";
