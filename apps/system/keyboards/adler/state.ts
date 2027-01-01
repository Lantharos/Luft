import { createMemo, createSignal } from "@lantharos/adler";
import { usesAltGr } from "./board/levels.ts";
import sample from "./sample.ts";
import { NOTHING, type DeadKey, type Layout, type Levels, type Options, type Pair, type Sign } from "./types.ts";

export interface Method {
  id: string;
  name: string;
  short: string;
  rules: { keys: string; text: string; after?: string }[];
  words: { keys: string; text: string }[];
  sequences: { keys: string; text: string }[];
}

const [english, albanian] = sample.layouts as unknown as Layout[];
const [layouts, setLayouts] = createSignal<Layout[]>([
  { ...english!, id: "accents", name: "English with accents", short: "en" },
  { ...albanian!, id: "code", name: "Albanian for code", short: "sq" },
]);
export { layouts };
export const methods: Method[] = [
  {
    id: "shqip",
    name: "Shqip",
    short: "ë",
    rules: [
      { keys: 'e"', text: "ë" },
      { keys: 'E"', text: "Ë" },
      { keys: "c,", text: "ç" },
      { keys: "C,", text: "Ç" },
      { keys: "->", text: "→" },
      { keys: "<-", text: "←" },
      { keys: "=>", text: "⇒" },
      { keys: "--", text: "–" },
      { keys: "...", text: "…" },
      { keys: "'", text: "’", after: "[a-z]" },
      { keys: "1/2", text: "½" },
      { keys: "!=", text: "≠" },
      { keys: "<=", text: "≤" },
      { keys: ">=", text: "≥" },
    ],
    words: [
      { keys: "ty", text: "Tungjatjeta" },
      { keys: "flm", text: "Faleminderit" },
      { keys: "mir", text: "Mirëmëngjes" },
      { keys: "mir", text: "Mirupafshim" },
    ],
    sequences: [
      { keys: "ae", text: "æ" },
      { keys: "ss", text: "ß" },
      { keys: "oc", text: "©" },
    ],
  },
];

export type Page = { kind: "layout" | "method"; id: string };
const [page, open] = createSignal<Page>({ kind: "layout", id: "accents" });
const [selected, select] = createSignal<string | null>(null);
/** The dead key whose results are on the keys. */
const [deadKey, showDeadKey] = createSignal<string | null>(null);
const [held, hold] = createSignal<ReadonlySet<string>>(new Set());
export { page, selected, select, deadKey, showDeadKey, held, hold };

export function openPage(next: Page) {
  select(null);
  showDeadKey(null);
  hold(new Set<string>());
  open(next);
}

export const layout = createMemo(() => layouts().find(({ id }) => id === page().id) ?? layouts()[0]!);
export const method = createMemo(() => methods.find(({ id }) => id === page().id) ?? methods[0]!);
export const altGr = createMemo(() => usesAltGr(layout().keys));
export const levelsOf = (key: string): Levels => layout().keys[key] ?? NOTHING;

const edit = (change: Partial<Layout>) =>
  setLayouts((all) => all.map((each) => (each.id === layout().id ? { ...each, ...change } : each)));
export const setOptions = (options: Options) => edit({ options });
export const assign = (key: string, level: number, symbol: Sign) =>
  edit({ keys: { ...layout().keys, [key]: levelsOf(key).map((old, at) => (at === level ? symbol : old)) as Levels } });

const standard = sample.dead as Record<string, { symbol: string; spacing: string; pairs: Pair[] }>;
const spelled = (keysym: string) => keysym.replace("dead_", "");

/** The dead keys on this layout, in the order their keys come. */
export const deadKeys = createMemo<DeadKey[]>(() => {
  const own = layout().dead;
  const found = new Map(own.map((each) => [each.keysym, each]));
  const keys = Object.values(layout().keys);
  for (const symbol of [0, 1, 2, 3].flatMap((level) => keys.map((levels) => levels[level]!))) {
    if (symbol.kind !== "dead" || found.has(symbol.keysym) || !standard[symbol.keysym]) continue;
    found.set(symbol.keysym, { ...standard[symbol.keysym]!, keysym: symbol.keysym, name: spelled(symbol.keysym) });
  }
  return [...found.values()];
});
const TELLING = ["a", "e", "o", "u", "n", "c", "s", "z", "d", "A"];
/** The letters European languages use, which most people have seen. */
const FAMILIAR = /^[À-ſ]$/;
/** A dead key as it looks on a letter, which is easier to tell apart than the accent alone. */
export const onLetter = ({ pairs, symbol }: DeadKey) => {
  const made = TELLING.flatMap((letter) => pairs.find(({ base }) => base === letter)?.text ?? []);
  return made.find((text) => FAMILIAR.test(text)) ?? made.find((text) => text.length === 1) ?? symbol;
};
export const openDead = createMemo(() => deadKeys().find(({ keysym }) => keysym === deadKey()));
