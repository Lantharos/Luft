import { createEffect, createSignal, every, onCleanup, setFullscreen, untrack, windowFullscreen } from "@lantharos/adler";
import { stayAwake } from "../shell/awake.ts";
import { open, select, siblings } from "../shell/viewer.ts";

const LASTS = 5000;
const [running, run] = createSignal(false);

/** Whether the photos change by themselves. */
export const slideshow = running;

export function startSlideshow() {
  setFullscreen(true);
  run(true);
}
export function stopSlideshow() {
  run(false);
  setFullscreen(false);
}

function next() {
  const photos = siblings().filter((item) => item.kind === "image");
  const at = photos.findIndex((item) => item.path === open()?.path);
  const after = photos[(at + 1) % photos.length];
  if (after) select(after);
}

/** Goes on for as long as the photos fill the screen. */
export function runSlideshow() {
  createEffect(() => {
    if (!running()) return;
    let full = untrack(windowFullscreen);
    createEffect(() => {
      if (full && !windowFullscreen()) run(false);
      full = windowFullscreen();
    });
    stayAwake();
    createEffect(() => {
      open();
      onCleanup(every(LASTS, () => untrack(next)));
    });
  });
}
