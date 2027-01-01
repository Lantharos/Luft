import { graphemes } from "@luft/kontur";
import type { DeadKey } from "../types.ts";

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
/** Letters to show an accent on, in the order they tell it apart best. */
const TELLING = ["a", "e", "o", "u", "n", "c", "s", "z", "d", "A"];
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

const made = ({ pairs }: DeadKey) => new Set(pairs.map(({ text }) => text));

/** A dead key as it looks on a letter, which is easier to tell apart than the accent alone. */
export function onLetter(dead: DeadKey, letters: string) {
  const all = made(dead);
  const own = [...letters].find((letter) => all.has(letter));
  if (own) return own;
  const telling = TELLING.flatMap((letter) => dead.pairs.find(({ base }) => base === letter)?.text ?? []);
  const shown = telling.find((text) => FAMILIAR.test(text)) ?? telling.find((text) => text.length === 1);
  if (shown || graphemes(dead.symbol).length === 1) return shown ?? dead.symbol;
  return dead.pairs.find(({ text }) => text.length === 1)?.text ?? "◌";
}

/** How early a language needs a dead key, or nothing when it has no use for it. */
export function wantedAt(dead: DeadKey, letters: string) {
  const all = made(dead);
  const at = [...letters].findIndex((letter) => all.has(letter));
  return at === -1 ? undefined : at;
}
