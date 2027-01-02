import { onCleanup } from "@lantharos/adler";
import { keepAwake } from "../commands.ts";

let holding = 0;

/** Keeps the screen on for as long as whatever called it is there. */
export function stayAwake() {
  if (!holding++) void keepAwake(true);
  onCleanup(() => {
    if (!--holding) void keepAwake(false);
  });
}
