import type { DeadKey } from "../commands.ts";

/** The accented letters of each language, the common ones first. */
const LETTERS: Record<string, string> = {
  az: "əıöğüşç",
  bs: "čšžćđ",
  ca: "àéòèíóçúïü",
  cs: "áíéěšřžýčůúďťňó",
  cy: "ŵŷâêîôûï",
  da: "åøæé",
  de: "äöüß",
  el: "άίόέήύώϊϋ",
  en: "éèïñçüöêà",
  eo: "ĉĝĥĵŝŭ",
  es: "óíáéñúü",
  et: "äõüöšž",
  eu: "ñç",
  fi: "äöåšž",
  fo: "øðáíæóúý",
  fr: "éèàêçùôâûîëïüœ",
  ga: "áéíóú",
  gl: "óíáéñú",
  hr: "čšžćđ",
  hu: "áéőöóíüúű",
  is: "áðíóþéúöæý",
  it: "èàùòìé",
  lt: "ėšįųžčūąę",
  lv: "āīēšžūņļčģķ",
  mt: "ħżġċà",
  nb: "øåæéò",
  nl: "ëéïèöüó",
  nn: "øåæéò",
  no: "øåæéò",
  pl: "łążęśćóńź",
  pt: "ãçáéíóêõúâàô",
  ro: "ăâîșțşţ",
  se: "áčđŋšŧž",
  sk: "áíéčžšýľúťôóňäďĺŕ",
  sl: "čšž",
  sq: "ëç",
  sr: "čšžćđ",
  sv: "äåöé",
  tr: "ışğüöç",
  vi: "àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêđìíịỉĩòóọỏõôơùúụủũưỳýỵỷỹ",
};
/** Letters to show what an accent does on, in the order they’re read out. */
const EXAMPLES = ["a", "e", "i", "o", "u", "n", "c", "s", "z", "g"];
const EXAMPLES_SHOWN = 5;
/** One character that isn’t a loose mark. */
const SINGLE = /^\P{M}$/u;
/** The letters European languages use, which most people have seen. */
const FAMILIAR = /^[À-ſ]$/;

/** The accented letters of a language, by its two or three letter code. */
export function lettersOf(language: string) {
  try {
    return LETTERS[new Intl.Locale(language).language] ?? "";
  } catch {
    return "";
  }
}

/** A few of the letters an accent makes, the ones its language uses first. */
export function examplesOf({ symbol, pairs }: DeadKey, letters: string) {
  const all = new Map(pairs.filter(({ text }) => SINGLE.test(text)).map(({ base, text }) => [base, text]));
  const usual = EXAMPLES.flatMap((base) => all.get(base) ?? []);
  const own = [...letters].filter((letter) => usual.includes(letter));
  const familiar = usual.filter((text) => FAMILIAR.test(text));
  const rest = [...all.values()].filter((text) => !usual.length || text === text.toLowerCase());
  const examples = new Set([...own, ...familiar, ...usual, ...rest]);
  return [...examples].slice(0, EXAMPLES_SHOWN).join(" ") || symbol;
}

/** How early a language needs a dead key, or nothing when it has no use for it. */
export function wantedAt(dead: DeadKey, letters: string) {
  const all = new Set(dead.pairs.map(({ text }) => text));
  const at = [...letters].findIndex((letter) => all.has(letter));
  return at === -1 ? undefined : at;
}
