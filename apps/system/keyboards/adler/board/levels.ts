import type { DeadKey, Layout, Pair, Sign } from "../commands.ts";

export type Keys = Layout["keys"];
/** What a key types alone, with Shift, with AltGr, and with both. */
export type Levels = Keys[string];

export const EMPTY: Sign = { keysym: "", text: "", kind: "empty" };
export const NOTHING: Levels = [EMPTY, EMPTY, EMPTY, EMPTY];

export const SHIFT = 1;
export const ALTGR = 2;

/** The level a key types on, which is a lower one where it has nothing of its own. */
export function typedLevel(levels: Levels, level: number): number {
  if (!level || levels[level]!.kind !== "empty") return level;
  if (level === SHIFT + ALTGR) return levels[ALTGR].kind !== "empty" ? ALTGR : typedLevel(levels, SHIFT);
  return 0;
}

/** Whether one letter says it all, because Shift only makes it a capital. */
export function isLetter([alone, shifted]: Levels) {
  return (
    alone.kind === "character" &&
    shifted.kind === "character" &&
    alone.text !== shifted.text &&
    alone.text.toUpperCase() === shifted.text
  );
}

export const glyph = ({ kind, text }: Sign) => (kind === "compose" ? "⎄" : kind === "empty" ? "" : text);

export const usesAltGr = (keys: Keys) =>
  Object.values(keys).some((levels) => levels[2].kind !== "empty" || levels[3].kind !== "empty");

/** What a key makes right after a dead key. */
export function after(levels: Levels, pairs: Map<string, Pair>, dead: DeadKey[]): Levels {
  return levels.map((symbol) => {
    const pair = symbol.kind === "character" ? pairs.get(symbol.text) : undefined;
    if (!pair) return EMPTY;
    const next = pair.next && dead.find(({ keysym }) => keysym === pair.next);
    return next
      ? { keysym: next.keysym, text: next.symbol, kind: "dead" }
      : { keysym: "", text: pair.text, kind: "character" };
  }) as Levels;
}
