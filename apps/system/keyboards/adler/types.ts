export type Kind = "empty" | "character" | "dead" | "compose" | "function";

export interface Sign {
  keysym: string;
  text: string;
  kind: Kind;
}

/** What a key types alone, with Shift, with AltGr, and with both. */
export type Levels = [Sign, Sign, Sign, Sign];

export interface Pair {
  base: string;
  text: string;
  next?: string;
}

export interface DeadKey {
  keysym: string;
  name: string;
  symbol: string;
  spacing: string;
  pairs: Pair[];
}

export type AltGr = "ralt" | "lalt" | "alt" | "rctrl" | "menu" | "rwin" | "caps";
export type ComposeKey = "none" | "ralt" | "rctrl" | "menu" | "rwin" | "caps" | "sclk" | "prsc";
export type CapsLock = "capslock" | "shiftlock" | "escape" | "swapescape" | "backspace" | "ctrl" | "none";

export interface Options {
  altgr: AltGr;
  compose: ComposeKey;
  caps: CapsLock;
}

export interface Layout {
  id: string;
  name: string;
  short: string;
  language: string;
  base: string | null;
  keys: Record<string, Levels>;
  dead: DeadKey[];
  options: Options;
}

export const EMPTY: Sign = { keysym: "", text: "", kind: "empty" };
export const NOTHING: Levels = [EMPTY, EMPTY, EMPTY, EMPTY];
