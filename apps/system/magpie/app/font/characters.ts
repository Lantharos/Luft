import { t } from "@lantharos/kontur";

export type Ranges = readonly (readonly [number, number])[];

/** How many characters stand in for a sentence a font has no letters for. */
const FALLBACK = 32;
const BLANK = /[\s\p{C}\p{Z}]/u;

const has = (ranges: Ranges, codepoint: number) => ranges.some(([start, end]) => codepoint >= start && codepoint <= end);

const covers = (ranges: Ranges, text: string) =>
  [...text].every((character) => BLANK.test(character) || has(ranges, character.codePointAt(0)!));

export const count = (ranges: Ranges) => ranges.reduce((total, [start, end]) => total + end - start + 1, 0);

/** Every character that can be seen. */
export const characters = (ranges: Ranges): string[] =>
  ranges.flatMap(([start, end]) =>
    Array.from({ length: end - start + 1 }, (_, index) => String.fromCodePoint(start + index)).filter(
      (character) => !BLANK.test(character),
    ),
  );

/** What a font is mostly for, which is everything in one without letters. */
function letters(ranges: Ranges): string[] {
  const all = characters(ranges);
  const found = all.filter((character) => /\p{L}/u.test(character) && !/\p{Script=Latin}/u.test(character));
  return found.length ? found : all;
}

/** Something to read in a font: what it suggests itself, a sentence, or what it has. */
export function sampleOf(ranges: Ranges, suggested: string | null): string {
  if (suggested && covers(ranges, suggested)) return suggested;
  const pangram = t("magpie-font-pangram");
  if (covers(ranges, pangram)) return pangram;
  return (letters(ranges).slice(0, FALLBACK).join("").match(/.{1,8}/gu) ?? []).join(" ");
}

/** Two letters that show what a font looks like. */
export const pair = (ranges: Ranges) => (covers(ranges, "Aa") ? "Aa" : letters(ranges).slice(0, 2).join(""));

/** The character that's shown large at first. */
export const first = (ranges: Ranges) => (covers(ranges, "g") ? "g" : (letters(ranges)[0] ?? ""));

export const hex = (character: string) =>
  `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`;
