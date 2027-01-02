import { createSignal } from "@lantharos/adler";
import { focus } from "@lantharos/kontur";
import { showText } from "../settings.ts";
import { opened } from "../workspace/tabs.ts";

export const searchField = Symbol("search");

export const [searching, search] = createSignal(false);
export const [replacing, replace] = createSignal(false);
export const [query, setQuery] = createSignal("");

/** Starts to look for what is selected, or for what was looked for before. */
export function find(replaces = false) {
  const open = opened();
  if (!open) return;
  showText();
  const chosen = open.document.selectedText();
  if (chosen && !chosen.includes("\n")) setQuery(chosen);
  if (replaces) replace(true);
  search(true);
  focus(searchField);
}
