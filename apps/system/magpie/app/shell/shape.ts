import { openWindowAfter, resizeWindow, screen, untrack } from "@lantharos/adler";
import { panelInset } from "@lantharos/kontur";
import { HEADER } from "./header.tsx";

/** How much of the screen a window takes at most when it opens. */
const MOST = 0.86;
/** The least a window needs for its buttons. */
const [NARROWEST, LOWEST] = [460, 320];

let waiting: (() => void) | null = null;

/** Lets the window take the shape of the file it is there for, as soon as that's known. */
export function awaitShape() {
  waiting?.();
  openWindowAfter(new Promise<void>((known) => (waiting = known)));
}

/** Says that the file has no shape of its own. */
export function unshaped() {
  waiting?.();
  waiting = null;
}

const fitted = (width: number, height: number) =>
  resizeWindow(Math.max(NARROWEST, Math.round(width)), Math.max(LOWEST, Math.round(height)));

/** Fits the window around a picture of this size, above a dock of this height. */
export function fitPicture(width: number, height: number, dock = 0) {
  if (!waiting) return;
  const room = untrack(screen);
  const [sides, rest] = [panelInset * 2, HEADER + (dock || panelInset)];
  const scale = Math.min(1, (room.width * MOST - sides) / width, (room.height * MOST - rest) / height);
  fitted(width * scale + sides, height * scale + rest);
  unshaped();
}

/** Fits the window around pages this wide, which are as tall as this together. */
export function fitPages(width: number, height: number) {
  if (!waiting) return;
  fitted(width, Math.min(untrack(screen).height * MOST, height + HEADER));
  unshaped();
}
