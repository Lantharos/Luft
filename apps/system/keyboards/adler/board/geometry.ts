import type { Geometry } from "../commands.ts";
import { HOME, LOWER, NUMBERS, UPPER } from "./codes.ts";

export const geometries: readonly (readonly [Geometry, string])[] = [
  ["ansi", "ANSI"],
  ["iso", "ISO"],
  ["jis", "JIS"],
];

/** The keys that are called something in every language. */
export type KeyName = "ctrl" | "super" | "alt" | "menu" | "back" | "backspace" | "tab" | "enter" | "caps-lock" | "shift";
type Label = KeyName | "無変換" | "変換" | "かな";

export interface Cap {
  name: string;
  x: number;
  y: number;
  width: number;
  /** What’s written on a key that types nothing. */
  label?: Label;
  enter?: boolean;
}

export const WIDTH = 15;
export const HEIGHT = 5;

const row = (names: string[], start: number, y: number): Cap[] =>
  names.map((name, index) => ({ name, x: start + index, y, width: 1 }));
const wide = (name: string, x: number, y: number, width: number, label?: Label): Cap => ({ name, x, y, width, label });

const LEFT: [name: string, width: number, label?: Label][] = [
  ["LCTL", 1.25, "ctrl"],
  ["LWIN", 1.25, "super"],
  ["LALT", 1.25, "alt"],
];
const RIGHT: typeof LEFT = [
  ["RALT", 1.25, "alt"],
  ["RWIN", 1.25, "super"],
  ["COMP", 1.25, "menu"],
  ["RCTL", 1.25, "ctrl"],
];
const SPACE: Record<Geometry, typeof LEFT> = {
  ansi: [["SPCE", 6.25]],
  iso: [["SPCE", 6.25]],
  jis: [
    ["MUHE", 1.25, "無変換"],
    ["SPCE", 2.5],
    ["HENK", 1.25, "変換"],
    ["HKTG", 1.25, "かな"],
  ],
};

function bottom(geometry: Geometry): Cap[] {
  let x = 0;
  return [...LEFT, ...SPACE[geometry], ...RIGHT].map(([name, width, label]) => {
    const cap = wide(name, x, 4, width, label);
    x += width;
    return cap;
  });
}

/** The keys of a keyboard from the numbers down, in units of one letter key. */
export function caps(geometry: Geometry): Cap[] {
  const jis = geometry === "jis";
  const ansi = geometry === "ansi";
  const lower = geometry === "iso" ? ["LSGT", ...LOWER] : jis ? [...LOWER, "AB11"] : LOWER;
  const shift = geometry === "iso" ? 1.25 : 2.25;
  return [
    ...row(jis ? ["TLDE", ...NUMBERS, "AE13"] : ["TLDE", ...NUMBERS], 0, 0),
    jis ? wide("BKSP", 14, 0, 1, "back") : wide("BKSP", 13, 0, 2, "backspace"),
    wide("TAB", 0, 1, 1.5, "tab"),
    ...row(UPPER, 1.5, 1),
    ansi ? wide("BKSL", 13.5, 1, 1.5) : { ...wide("RTRN", 13.5, 1, 1.5, "enter"), enter: true },
    wide("CAPS", 0, 2, 1.75, "caps-lock"),
    ...row(HOME, 1.75, 2),
    ansi ? wide("RTRN", 12.75, 2, 2.25, "enter") : wide("BKSL", 12.75, 2, 1),
    wide("LFSH", 0, 3, shift, "shift"),
    ...row(lower, shift, 3),
    wide("RTSH", shift + lower.length, 3, WIDTH - shift - lower.length, "shift"),
    ...bottom(geometry),
  ];
}

const middle = ({ x, width }: Cap) => x + width / 2;

/** The next key that types something in the direction of an arrow key. */
export function beyond(geometry: Geometry, name: string, arrow: string): string | undefined {
  const all = caps(geometry);
  const from = all.find((cap) => cap.name === name);
  if (!from) return;
  const typing = all.filter((cap) => !cap.label);
  const along = typing.filter(({ y }) => y === from.y);
  if (arrow === "Left") return along.findLast(({ x }) => x < from.x)?.name;
  if (arrow === "Right") return along.find(({ x }) => x > from.x)?.name;
  const row = typing.filter(({ y }) => y === from.y + (arrow === "Up" ? -1 : 1));
  const distance = (cap: Cap) => Math.max(0, Math.abs(middle(cap) - middle(from)) - cap.width / 2);
  return row.toSorted((one, other) => distance(one) - distance(other))[0]?.name;
}

export function guessGeometry(layout: string | null): Geometry {
  const base = layout?.split(/[(+]/)[0];
  if (base === "jp") return "jis";
  return !base || ["us", "cn", "kr", "th", "il", "tw"].includes(base) ? "ansi" : "iso";
}
