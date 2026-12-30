import { onCleanup, onKey } from "@lantharos/adler";
import { textFocused } from "../input/focus.ts";

type Turn = (key: string) => boolean;

const pages: Turn[] = [];

/** Gives the page keys to the newest scrolling view that wants them, so a dialog's go before the page's behind it. */
export function takePageKeys(turn: Turn) {
  pages.push(turn);
  onCleanup(() => pages.splice(pages.indexOf(turn), 1));
  onKey((key) => {
    if (pages.at(-1) !== turn || textFocused() || key.ctrl || key.alt || key.logo) return;
    return turn(key.key);
  });
}
