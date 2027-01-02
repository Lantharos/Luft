import { shortcutKey, type Key } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import { select, tabs } from "../workspace/tabs.ts";
import { COMMANDS, isAvailable } from "./commands.ts";

/** The 1 key, with 2 to 9 after it. */
const FIRST_DIGIT = 2;
const SIGNS: Record<string, string> = { plus: "+", minus: "−", comma: ",", slash: "/" };

const BY_KEYS = new Map(COMMANDS.flatMap((command) => (command.keys ?? []).map((keys) => [keys, command] as const)));

function nameOf(key: string) {
  if (key === "ctrl") return t("kontur-key-ctrl");
  if (key === "alt") return t("draft-key-alt");
  if (key === "shift") return t("draft-key-shift");
  if (key === "Tab") return t("draft-key-tab");
  return SIGNS[key] ?? key.toUpperCase();
}

/** The names on the keys of a shortcut. */
export const keyNames = (keys: string) => keys.split("+").map(nameOf);

/** Runs what a key stands for, and says whether it stood for anything. */
export function shortcut(key: Key): boolean {
  if (key.logo) return false;
  const digit = key.code - FIRST_DIGIT;
  if (key.alt && !key.ctrl && !key.shift && digit >= 0 && digit < 9) {
    const tab = digit === 8 ? tabs().at(-1) : tabs()[digit];
    if (tab && key.pressed) select(tab);
    return true;
  }
  const pressed = key.key === "ISO_Left_Tab" ? "Tab" : shortcutKey(key);
  const name = (key.ctrl ? "ctrl+" : "") + (key.alt ? "alt+" : "") + (key.shift ? "shift+" : "") + pressed;
  const command = BY_KEYS.get(name);
  if (!command) return false;
  if (key.pressed && isAvailable(command)) command.run();
  return true;
}
