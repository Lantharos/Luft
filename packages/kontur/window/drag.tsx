import { windowAction, type Drag } from "@lantharos/adler";
import { DOUBLE_CLICK } from "../input/clicks.ts";

/** How far the pointer goes before the window comes along, so a click leaves a maximized one alone. */
const SLACK = 4;

/** Moves the window by what it's on, and maximizes or restores it on a double click. */
export function windowDrag(): Drag {
  let clicked = 0;
  let held = false;
  return {
    start: () => {
      const again = Date.now() - clicked <= DOUBLE_CLICK;
      clicked = again ? 0 : Date.now();
      held = !again;
      if (again) windowAction("toggle-maximize");
    },
    move: (dx, dy) => {
      if (!held || Math.hypot(dx, dy) < SLACK) return;
      held = false;
      clicked = 0;
      windowAction("move");
    },
  };
}

export function WindowDragRegion() {
  return <view class="absolute inset-0" onDrag={windowDrag()} />;
}
