import { shortcutKey, type Key } from "@lantharos/adler";
import { clear, copySelection, scrollTo, scrollToCommand, selectAll } from "../commands.ts";
import { openPreferences } from "../preferences/index.tsx";
import { zoom } from "../preferences/settings.ts";
import { closePane, pasteInto } from "./actions.tsx";
import {
  current,
  find,
  focusBeside,
  openTab,
  placed,
  selectTab,
  shiftTab,
  splitPane,
  stepTab,
  tabs,
} from "./workspace.ts";

const pane = () => current()!.pane();

const ACTIONS: Record<string, () => void> = {
  "ctrl+shift+t": () => openTab(),
  "ctrl+shift+w": () => closePane(pane()),
  "ctrl+shift+d": () => splitPane("row"),
  "ctrl+shift+e": () => splitPane("column"),
  "ctrl+shift+f": () => find(pane()),
  "ctrl+shift+c": () => copySelection(pane()),
  "ctrl+shift+v": () => pasteInto(pane()),
  "shift+Insert": () => pasteInto(pane()),
  "ctrl+shift+a": () => selectAll(pane()),
  "ctrl+shift+k": () => clear(pane()),
  "ctrl+Prior": () => stepTab(-1),
  "ctrl+Next": () => stepTab(1),
  "ctrl+shift+Prior": () => shiftTab(-1),
  "ctrl+shift+Next": () => shiftTab(1),
  "ctrl+shift+Up": () => scrollToCommand(pane(), false),
  "ctrl+shift+Down": () => scrollToCommand(pane(), true),
  "ctrl+shift+Home": () => scrollTo(pane(), 0),
  "ctrl+shift+End": () => scrollTo(pane()),
  "ctrl+equal": () => zoom(1),
  "ctrl+plus": () => zoom(1),
  "ctrl+shift+plus": () => zoom(1),
  "ctrl+KP_Add": () => zoom(1),
  "ctrl+minus": () => zoom(-1),
  "ctrl+KP_Subtract": () => zoom(-1),
  "ctrl+0": () => zoom(0),
  "ctrl+KP_0": () => zoom(0),
  "ctrl+comma": openPreferences,
};

const ARROWS = new Set(["Left", "Right", "Up", "Down"]);
/** The 1 key, with 2 to 9 after it. */
const FIRST_DIGIT = 2;

function withAlt(key: Key): (() => void) | undefined {
  const digit = key.code - FIRST_DIGIT;
  if (digit >= 0 && digit < 9) return () => selectTab(digit === 8 ? tabs().at(-1) : tabs()[digit]);
  if (ARROWS.has(key.key) && placed().panes.length > 1) return () => focusBeside(key.key);
  return undefined;
}

/** Runs what a key stands for, and says whether it stood for anything. */
export function shortcut(key: Key): boolean {
  if (key.logo) return false;
  const name = (key.ctrl ? "ctrl+" : "") + (key.alt ? "alt+" : "") + (key.shift ? "shift+" : "") + shortcutKey(key);
  const action = ACTIONS[name] ?? (key.alt && !key.ctrl && !key.shift ? withAlt(key) : undefined);
  if (key.pressed) action?.();
  return !!action;
}
