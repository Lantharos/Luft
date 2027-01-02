import { t } from "@lantharos/kontur";
import { US_LABELS } from "../board/codes.ts";
import { ALTGR, SHIFT } from "../board/levels.ts";
import { EMPTY, type DeadKey, type Keys, type Levels, type Pair, type Sign } from "../types.ts";

export interface Place {
  key: string;
  level: number;
}

export const signOf = ({ keysym, symbol }: DeadKey): Sign => ({ keysym, text: symbol, kind: "dead" });

export function placesOf(keys: Keys, keysym: string): Place[] {
  return Object.entries(keys).flatMap(([key, levels]) =>
    levels.flatMap((sign, level) => (sign.keysym === keysym ? [{ key, level }] : [])),
  );
}

export function replaceOnKeys(keys: Keys, keysym: string, sign: Sign): Keys {
  return Object.fromEntries(
    Object.entries(keys).map(([name, levels]) => [
      name,
      levels.some((level) => level.keysym === keysym)
        ? (levels.map((level) => (level.keysym === keysym ? sign : level)) as Levels)
        : levels,
    ]),
  );
}

const single = (text: string) => [...text].length === 1;

/** The capitals of the letters that don’t have theirs yet. */
export function capitals(pairs: Pair[]): Pair[] {
  const bases = new Set(pairs.map(({ base }) => base));
  return pairs.flatMap(({ base, text, next }) => {
    const capital = base.toUpperCase();
    if (!single(base) || !single(capital) || capital === base || bases.has(capital) || next) return [];
    bases.add(capital);
    return [{ base: capital, text: text.toUpperCase() }];
  });
}

/** Leaves out a dead key, and no longer leads into it from others. */
export function without(keys: Keys, dead: DeadKey[], keysym: string) {
  return {
    keys: replaceOnKeys(keys, keysym, EMPTY),
    dead: dead
      .filter((each) => each.keysym !== keysym)
      .map((each) =>
        each.pairs.some(({ next }) => next === keysym)
          ? { ...each, pairs: each.pairs.map((pair) => (pair.next === keysym ? { ...pair, next: undefined } : pair)) }
          : each,
      ),
  };
}

const POSITIONS = ["below", "above"];
const PREFIXES = ["double", "inverted", "reversed"];

function split(word: string): string[] {
  const position = POSITIONS.find((each) => word.startsWith(each) && word.length > each.length);
  if (position) return [...split(word.slice(position.length)), position];
  const prefix = PREFIXES.find((each) => word.startsWith(each) && word.length > each.length);
  return prefix ? [prefix, ...split(word.slice(prefix.length))] : [word];
}

function spelled(keysym: string) {
  const name = keysym
    .replace(/^dead_/, "")
    .split("_")
    .flatMap(split)
    .join(" ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const standardNames = new Map<string, string>();
/** What a dead key that comes with the system is called. */
export function standardName(keysym: string) {
  let name = standardNames.get(keysym);
  if (name === undefined) standardNames.set(keysym, (name = t("keyboards-dead-standard", { keysym, spelled: spelled(keysym) })));
  return name;
}

/** What’s written on a key. */
export function keyLabel(keys: Keys, key: string) {
  const alone = keys[key]?.[0];
  if (alone && alone.kind !== "empty" && alone.kind !== "function" && alone.text.trim()) return alone.text.toUpperCase();
  return key === "SPCE" ? t("keyboards-key-space") : (US_LABELS[key] ?? key);
}

/** The keys to press together for a place, such as AltGr and E. */
export function chord(keys: Keys, { key, level }: Place) {
  return [
    ...(level & SHIFT ? [t("keyboards-key-shift")] : []),
    ...(level & ALTGR ? [t("keyboards-key-altgr")] : []),
    keyLabel(keys, key),
  ];
}
