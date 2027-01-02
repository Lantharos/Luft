import { after, createEffect, createMemo, createSignal, cursor, onCleanup, setFullscreen, windowFullscreen } from "@lantharos/adler";

const RESTS = 2200;
const [awake, wake] = createSignal(true);
let moved = 0;
let waiting: (() => void) | undefined;

function rest() {
  const left = moved + RESTS - Date.now();
  if (left > 0) waiting = after(left, rest);
  else {
    waiting = undefined;
    wake(false);
  }
}

/** Shows the controls again, until the pointer has rested for a moment. */
export function stir() {
  moved = Date.now();
  wake(true);
  waiting ??= after(RESTS, rest);
}

/** Whether the controls are in sight, which they always are in a window. */
export const controls = createMemo(() => !windowFullscreen() || awake());

export const toggleFullscreen = () => setFullscreen(!windowFullscreen());

/** Puts the pointer away with the controls. */
export function followPointer() {
  createEffect(() => {
    if (!windowFullscreen()) return;
    stir();
    createEffect(() => cursor(controls() ? "default" : "hidden"));
    onCleanup(() => cursor("default"));
  });
}
