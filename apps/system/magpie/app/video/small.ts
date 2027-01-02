import { createSignal, keepAbove, resizeWindow, untrack } from "@lantharos/adler";
import { windowSize } from "../shell/shape.ts";

const WIDTH = 400;
const LOWEST = 180;
const [shrunk, shrink] = createSignal(false);
/** How large the window was before it got small. */
let before: [number, number] = [0, 0];

/** Whether the window is only a small film above the others. */
export const small = shrunk;

export function startSmall(shape: number) {
  before = windowSize();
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
