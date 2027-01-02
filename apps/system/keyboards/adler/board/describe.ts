import { t } from "@lantharos/kontur";
import type { DeadKey, Sign } from "../commands.ts";
import { standardName } from "../layout/table.ts";
import { nameOf } from "../state/characters.ts";
import type { KeyName } from "./geometry.ts";

const LEVELS = ["alone", "shift", "altgr", "shift-altgr"] as const;
export const levelName = (level: number) => t(`keyboards-level-short-${LEVELS[level]!}`);

const isName = (label: string): label is KeyName => /^[a-z]/.test(label);
/** What’s written on a key that types nothing. */
export const writtenOn = ({ label = "" }: { label?: string }) => (isName(label) ? t(`keyboards-key-${label}`) : label);

function plainName(text: string) {
  if (/^[a-z]$/.test(text)) return t("keyboards-character-small", { letter: text });
  if (/^[A-Z]$/.test(text)) return t("keyboards-character-capital", { letter: text });
  if (/^[0-9]$/.test(text)) return t("keyboards-character-digit", { digit: Number(text) });
}

/** What a key types, in words. */
export function describe({ kind, text, keysym }: Sign, dead: DeadKey[]) {
  if (kind === "character") return plainName(text) ?? nameOf(text) ?? keysym.replaceAll("_", " ");
  if (kind === "dead") {
    const own = dead.find((each) => each.keysym === keysym);
    return own ? t("keyboards-symbol-dead-own", { name: own.name }) : t("keyboards-symbol-dead-standard", { name: standardName(keysym) });
  }
  if (kind === "compose") return t("keyboards-symbol-compose");
  return kind === "function" ? keysym.replaceAll("_", " ") : t("keyboards-symbol-nothing");
}

/** A level of a key and what it types, in words. */
export const describeLevel = (level: number, name: string) =>
  t("keyboards-level-described", { level: t(`keyboards-level-${LEVELS[level]!}`), name });
