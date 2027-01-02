import { createMemo, createSignal } from "@lantharos/adler";
import { notifyError } from "@lantharos/kontur";
import { ask } from "./request.ts";

export interface Character {
  text: string;
  name: string;
}

interface Indexed extends Character {
  lower: string;
  words: string[];
}

const [known, setKnown] = createSignal<Indexed[]>([]);
let asked = false;

function load() {
  if (asked) return;
  asked = true;
  ask<Character[]>("characters", "all").then((all) => {
    setKnown(
      all.flatMap(({ text, name }) => {
        const lower = name.toLowerCase();
        return name && [...text].length === 1 ? [{ text, name, lower, words: lower.split(" ") }] : [];
      }),
    );
  }, notifyError);
}

/** Every character one key can type. */
export function characters(): readonly Character[] {
  load();
  return known();
}

const names = createMemo(() => new Map(known().map(({ text, name }) => [text, name])));
export function nameOf(text: string) {
  load();
  return names().get(text);
}

function rank({ text, lower, words }: Indexed, wanted: string, parts: string[]) {
  if (text === wanted) return 0;
  if (lower === wanted) return 1;
  if (lower.startsWith(wanted)) return 2;
  if (parts.every((part) => words.some((word) => word.startsWith(part)))) return 3;
  return lower.includes(wanted) ? 4 : -1;
}

/** The characters with these words in their name, or the one that was typed, best first. */
export function findCharacters(term: string): readonly Character[] {
  load();
  const typed = term.trim();
  const wanted = typed.toLowerCase();
  if (!wanted) return known();
  const parts = wanted.split(/\s+/);
  const found: Indexed[][] = [[], [], [], [], []];
  for (const character of known()) {
    const place = character.text === typed ? 0 : rank(character, wanted, parts);
    if (place !== -1) found[place]!.push(character);
  }
  return found.flat();
}
