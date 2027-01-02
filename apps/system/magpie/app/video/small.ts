import { createSignal, keepAbove, resizeWindow, untrack } from "@lantharos/adler";

const WIDTH = 400;
const LOWEST = 180;
const [shrunk, shrink] = createSignal(false);
/** How large the window is, and was before it got small. */
let size: [number, number] = [0, 0];
let before = size;

/** Whether the window is only a small film above the others. */
export const small = shrunk;
export const followSize = (width: number, height: number) => (size = [width, height]);

export function startSmall(shape: number) {
  before = size;
  shrink(true);
  keepAbove(true);
  resizeWindow(WIDTH, Math.max(LOWEST, Math.round(WIDTH / shape)));
}

export function endSmall() {
  if (!untrack(shrunk)) return;
  shrink(false);
  keepAbove(false);
  resizeWindow(...before);
}
