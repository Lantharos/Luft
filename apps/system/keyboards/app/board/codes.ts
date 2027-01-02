const numbered = (row: string, count: number) =>
  Array.from({ length: count }, (_, index) => row + String(index + 1).padStart(2, "0"));

export const NUMBERS = numbered("AE", 12);
export const UPPER = numbered("AD", 12);
export const HOME = numbered("AC", 11);
export const LOWER = numbered("AB", 10);

const run = (first: number, names: string[]) => names.map((name, index) => [first + index, name] as const);

/** The keys by the numbers the kernel gives them. */
export const NAMES = new Map<number, string>([
  ...run(2, NUMBERS),
  [14, "BKSP"],
  [15, "TAB"],
  ...run(16, UPPER),
  [28, "RTRN"],
  [29, "LCTL"],
  ...run(30, HOME),
  [41, "TLDE"],
  [42, "LFSH"],
  [43, "BKSL"],
  ...run(44, LOWER),
  [54, "RTSH"],
  [56, "LALT"],
  [57, "SPCE"],
  [58, "CAPS"],
  [70, "SCLK"],
  [86, "LSGT"],
  [89, "AB11"],
  [92, "HENK"],
  [93, "HKTG"],
  [94, "MUHE"],
  [97, "RCTL"],
  [99, "PRSC"],
  [100, "RALT"],
  [124, "AE13"],
  [125, "LWIN"],
  [126, "RWIN"],
  [127, "COMP"],
]);

const written = (names: string[], labels: string) => names.map((name, index) => [name, labels[index]!] as const);

/** What’s written on a key where a layout types nothing with it. */
export const US_LABELS: Record<string, string> = Object.fromEntries([
  ["TLDE", "`"],
  ...written(NUMBERS, "1234567890-="),
  ["AE13", "¥"],
  ...written(UPPER, "QWERTYUIOP[]"),
  ["BKSL", "\\"],
  ...written(HOME, "ASDFGHJKL;'"),
  ["LSGT", "<"],
  ...written(LOWER, "ZXCVBNM,./"),
  ["AB11", "ろ"],
]);

/** Whether a key types something, instead of changing what others type. */
export const types = (name: string) => name === "SPCE" || name in US_LABELS;
