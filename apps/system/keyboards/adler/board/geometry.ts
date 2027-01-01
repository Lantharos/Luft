export type Geometry = "ansi" | "iso" | "jis";

export interface Cap {
  name: string;
  x: number;
  y: number;
  width: number;
  /** What’s written on a key that types nothing. */
  label?: string;
  enter?: boolean;
}

export const WIDTH = 15;
/** How tall the row above the numbers is, next to the others. */
export const TOP = 0.66;
export const HEIGHT = TOP + 5;

const numbered = (row: string, count: number) =>
  Array.from({ length: count }, (_, index) => row + String(index + 1).padStart(2, "0"));
const NUMBERS = numbered("AE", 12);
const UPPER = numbered("AD", 12);
const HOME = numbered("AC", 11);
const LOWER = numbered("AB", 10);

const row = (names: string[], start: number, y: number): Cap[] =>
  names.map((name, index) => ({ name, x: start + index, y, width: 1 }));
const wide = (name: string, x: number, y: number, width: number, label?: string): Cap => ({ name, x, y, width, label });

function functions(): Cap[] {
  return [
    wide("ESC", 0, 0, 1, "escape"),
    ...Array.from({ length: 12 }, (_, index) => wide("FK" + (index + 1), index + 1, 0, 1, "F" + (index + 1))),
    wide("PRSC", 13, 0, 1, "print"),
    wide("SCLK", 14, 0, 1, "scroll"),
  ];
}

function bottom(geometry: Geometry): Cap[] {
  const keys: [name: string, width: number, label?: string][] =
    geometry === "jis"
      ? [
          ["LCTL", 1.25, "ctrl"],
          ["LWIN", 1.25, "super"],
          ["LALT", 1.25, "alt"],
          ["MUHE", 1.25, "無変換"],
          ["SPCE", 2.5],
          ["HENK", 1.25, "変換"],
          ["HKTG", 1.25, "かな"],
          ["RALT", 1.25, "alt"],
          ["RWIN", 1.25, "super"],
          ["COMP", 1.25, "menu"],
          ["RCTL", 1.25, "ctrl"],
        ]
      : [
          ["LCTL", 1.25, "ctrl"],
          ["LWIN", 1.25, "super"],
          ["LALT", 1.25, "alt"],
          ["SPCE", 6.25],
          ["RALT", 1.25, "alt"],
          ["RWIN", 1.25, "super"],
          ["COMP", 1.25, "menu"],
          ["RCTL", 1.25, "ctrl"],
        ];
  let x = 0;
  return keys.map(([name, width, label]) => {
    const cap = wide(name, x, 5, width, label);
    x += width;
    return cap;
  });
}

/** Every key of a keyboard, in units of one letter key. */
export function caps(geometry: Geometry): Cap[] {
  const jis = geometry === "jis";
  const ansi = geometry === "ansi";
  const lower =
    geometry === "iso" ? ["LSGT", ...LOWER] : jis ? [...LOWER, "AB11"] : LOWER;
  const shift = geometry === "iso" ? 1.25 : 2.25;
  return [
    ...functions(),
    ...row(jis ? ["TLDE", ...NUMBERS, "AE13"] : ["TLDE", ...NUMBERS], 0, 1),
    jis ? wide("BKSP", 14, 1, 1, "back") : wide("BKSP", 13, 1, 2, "backspace"),
    wide("TAB", 0, 2, 1.5, "tab"),
    ...row(UPPER, 1.5, 2),
    ansi ? wide("BKSL", 13.5, 2, 1.5) : { ...wide("RTRN", 13.5, 2, 1.5, "enter"), enter: true },
    wide("CAPS", 0, 3, 1.75, "caps-lock"),
    ...row(HOME, 1.75, 3),
    ansi ? wide("RTRN", 12.75, 3, 2.25, "enter") : wide("BKSL", 12.75, 3, 1),
    wide("LFSH", 0, 4, shift, "shift"),
    ...row(lower, shift, 4),
    wide("RTSH", shift + lower.length, 4, WIDTH - shift - lower.length, "shift"),
    ...bottom(geometry),
  ];
}

/** Where a row starts, in the same units. */
export const rowTop = (y: number) => (y ? TOP + y - 1 : 0);

export function guessGeometry(layout: string | null): Geometry {
  const base = layout?.split(/[(+]/)[0];
  if (base === "jp") return "jis";
  return !base || ["us", "cn", "kr", "th", "il", "tw"].includes(base) ? "ansi" : "iso";
}
