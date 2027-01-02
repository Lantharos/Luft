import { createMemo, createResource, createSignal } from "@lantharos/adler";
import { allCharacters, type Character } from "../commands.ts";

interface Indexed extends Character {
  lower: string;
  words: string[];
}

const [wanted, want] = createSignal(false);
const known = createResource(wanted, async () =>
  (await allCharacters()).flatMap<Indexed>(({ text, name }) => {
    const lower = name.toLowerCase();
    return name && [...text].length === 1 ? [{ text, name, lower, words: lower.split(" ") }] : [];
  }),
);

/** Every character one key can type, which are read the first time something asks for them. */
function all(): readonly Indexed[] {
  want(true);
  return known() ?? [];
}

const names = createMemo(() => new Map(known()?.map(({ text, name }) => [text, name])));
export function nameOf(text: string) {
  want(true);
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
  const typed = term.trim();
  const wanted = typed.toLowerCase();
  if (!wanted) return all();
  const parts = wanted.split(/\s+/);
  const found: Indexed[][] = [[], [], [], [], []];
  for (const character of all()) {
    const place = character.text === typed ? 0 : rank(character, wanted, parts);
    if (place !== -1) found[place]!.push(character);
  }
  return found.flat();
}
