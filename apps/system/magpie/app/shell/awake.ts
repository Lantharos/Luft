import { onCleanup } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import { keepAwake } from "../commands.ts";

let holding = 0;

/** Keeps the screen on for as long as whatever called it is there. */
export function stayAwake() {
  if (!holding++) void keepAwake(t("magpie-watching"));
  onCleanup(() => {
    if (!--holding) void keepAwake(null);
  });
}
