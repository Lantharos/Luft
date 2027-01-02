import { createEffect, cursor, onCleanup, onModifiers, open, untrack, type ViewProps } from "@lantharos/adler";
import { DOUBLE_CLICK } from "@lantharos/kontur";
import { pointed } from "../shell/stage.tsx";
import type { Reader } from "./reader.ts";

const SPEED = 0.0025;
/** How far the pointer goes before a press is more than a click. */
const MOVED = 3;

/** Scrolls, zooms, selects text and follows links with the mouse or a touchpad. */
export function readingGestures(reader: Reader): ViewProps {
  const { room, scrollBy, panBy, zoomBy, selection, pageAt, textOn, goTo } = reader;
  let held = false;
  let clicks = 0;
  let clicked = 0;
  let pressed: [number, number] = [0, 0];
  let moved: [number, number] = [0, 0];
  let selecting = false;
  onModifiers(({ ctrl }) => (held = ctrl));

  const linkAt = (x: number, y: number) => {
    const at = pageAt(x, y);
    return textOn(at.page).links.find(
      ({ area: [left, top, right, bottom] }) => at.x >= left && at.x <= right && at.y >= top && at.y <= bottom,
    );
  };
  createEffect(() => {
    const at = pointed();
    if (at) cursor(linkAt(at.x, at.y) ? "pointer" : selection.onText(at.x, at.y) ? "text" : "default");
  });
  onCleanup(() => cursor("default"));

  return {
    smoothScroll: true,
    onScroll(delta, sideways) {
      const at = untrack(pointed);
      if (held && at) return zoomBy(Math.exp(-delta * SPEED), [at.x, at.y]);
      scrollBy(delta);
      panBy(-sideways);
    },
    onClick() {
      const link = Math.hypot(...moved) <= MOVED && clicks === 1 && linkAt(...pressed);
      if (!link) return;
      if (link.to.address !== undefined) open(link.to.address);
      else goTo(link.to.page);
    },
    onDrag: {
      start(x, y) {
        const near = Math.hypot(x - pressed[0], y - pressed[1]) <= MOVED;
        clicks = near && Date.now() - clicked <= DOUBLE_CLICK ? clicks + 1 : 1;
        clicked = Date.now();
        pressed = [x, y];
        moved = [0, 0];
        selecting = selection.onText(x, y);
        selection.start(x, y, clicks);
      },
      move(x, y) {
        if (selecting) {
          const [right, down] = [pressed[0] + x, pressed[1] + y];
          const beyond = (at: number, size: number) => (Math.min(0, at) + Math.max(0, at - size)) / 4;
          scrollBy(beyond(down, room()[1]));
          panBy(-beyond(right, room()[0]));
          selection.extend(right, down);
        } else {
          scrollBy(moved[1] - y);
          panBy(x - moved[0]);
        }
        moved = [x, y];
      },
    },
  };
}
