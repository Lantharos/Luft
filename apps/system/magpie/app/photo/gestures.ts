import { after, onModifiers, startFileDrag, untrack, type ViewProps } from "@lantharos/adler";
import { DOUBLE_CLICK } from "@lantharos/kontur";
import { uriOf } from "../shell/kinds.ts";
import { pointed } from "../shell/stage.tsx";
import { step } from "../shell/viewer.ts";
import type { Viewport } from "./viewport.ts";

const WHEEL = 1.25;
const TOUCHPAD = 0.0025;
/** How far fingers go sideways for the next photo, and how long they rest before another one. */
const SWIPE = 140;
const RESTS = 220;
/** How far a photo is pulled before it comes along to another app. */
const PULL = 10;

/** Zooms, moves and leafs through photos with the mouse, a touchpad or fingers. */
export function photoGestures(viewport: Viewport, path: () => string): ViewProps {
  const pointer = (): [number, number] => {
    const at = untrack(pointed);
    return at ? [at.x, at.y] : [0, 0];
  };
  let clicked = 0;
  let pulled: [number, number] = [0, 0];
  let given = false;
  let travel = 0;
  let swiped = false;
  let resting: (() => void) | undefined;
  let held = false;
  onModifiers(({ ctrl }) => (held = ctrl));

  function swipe(by: number) {
    resting?.();
    resting = after(RESTS, () => {
      travel = 0;
      swiped = false;
    });
    travel += by;
    if (swiped || Math.abs(travel) < SWIPE) return;
    swiped = true;
    step(travel > 0 ? 1 : -1);
  }
  return {
    onScroll(delta, sideways, notches) {
      if (notches) viewport.zoomBy(WHEEL ** -notches, pointer());
      else if (held) viewport.zoomBy(Math.exp(-delta * TOUCHPAD), pointer(), false);
      else if (viewport.zoomed()) viewport.pan(-sideways, -delta);
      else if (Math.abs(sideways) > Math.abs(delta)) swipe(sideways);
    },
    onClick() {
      const again = Date.now() - clicked <= DOUBLE_CLICK;
      clicked = again ? 0 : Date.now();
      if (again) viewport.toggle(pointer());
    },
    onDrag: {
      start() {
        pulled = [0, 0];
        given = false;
      },
      move(x, y) {
        if (viewport.zoomed()) {
          viewport.pan(x - pulled[0], y - pulled[1]);
          pulled = [x, y];
        } else if (!given && Math.hypot(x, y) > PULL) {
          given = true;
          startFileDrag([uriOf(path())]);
        }
      },
    },
  };
}
