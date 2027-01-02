import { t, type IconName } from "@lantharos/kontur";
import { findFiles, recent, type Bit } from "../commands.ts";
import { iconOf, nameOf, parentOf, written } from "../names.ts";
import { showText } from "../settings.ts";
import { open } from "../workspace/opening.ts";
import { current, opened, openTabs } from "../workspace/tabs.ts";
import { COMMANDS, isAvailable } from "./commands.ts";

/** Something to choose in the palette. */
export interface Item {
  key: string;
  icon?: IconName;
  name: Bit[];
  detail?: Bit[];
  keys?: string;
  run: () => void;
}

const plain = (text: string): Bit[] => [{ text, found: false }];

/** Marks each of the words in a text, if all of them are in it. */
function marked(text: string, words: string[]): Bit[] | null {
  const small = text.toLocaleLowerCase();
  const places = words.map((word) => [small.indexOf(word), word.length] as const).sort(([a], [b]) => a - b);
  if (places.some(([at]) => at < 0)) return null;
  const bits: Bit[] = [];
  let end = 0;
  for (const [at, length] of places) {
    if (at > end) bits.push({ text: text.slice(end, at), found: false });
    if (at + length > end) bits.push({ text: text.slice(Math.max(at, end), at + length), found: true });
    end = Math.max(end, at + length);
  }
  return [...bits, { text: text.slice(end), found: false }];
}

const wordsOf = (typed: string) => typed.toLocaleLowerCase().split(/\s+/).filter(Boolean);

const fileItem = (path: string, name: Bit[], detail: Bit[]): Item => ({
  key: path,
  icon: iconOf(nameOf(path)),
  name,
  detail,
  run: () => void open(path),
});

/** Files that are open or were lately, besides the one in front. */
function nearby(words: string[]): Item[] {
  const here = current()?.open?.file().path;
  const open = openTabs().flatMap((tab) => tab.open!.file().path ?? []);
  return [...new Set([...open, ...recent().files])].flatMap((path) => {
    const name = path !== here && marked(nameOf(path), words);
    return name ? [fileItem(path, name, plain(written(parentOf(path))))] : [];
  });
}

/** Looks for files by their letters, in the folder if one is open. Without any, files of lately come first. */
export async function fileItems(typed: string, indexed: boolean): Promise<Item[]> {
  const near = typed && indexed ? [] : nearby(wordsOf(typed));
  if (!indexed) return near;
  const known = new Set(near.map(({ key }) => key));
  const found = (await findFiles(typed)).filter(({ path }) => !known.has(path));
  return [...near, ...found.map(({ path, name, folder }) => fileItem(path, name, folder))];
}

export function commandItems(typed: string): Item[] {
  const words = wordsOf(typed);
  return COMMANDS.filter(isAvailable).flatMap(({ title, keys, editorKeys, run }) => {
    const name = marked(t(title), words);
    return name ? [{ key: title, name, keys: keys?.[0] ?? editorKeys, run }] : [];
  });
}

export function lineItems(typed: string): Item[] {
  const document = opened()?.document;
  if (!document) return [];
  const { lines } = document.state();
  const [line, column] = typed.split(/[:,]/).map((part) => Number.parseInt(part, 10));
  if (!line) return [{ key: "line", name: plain(t("draft-line-prompt", { lines })), run: () => {} }];
  const target = Math.min(line, lines);
  return [
    {
      key: "line",
      name: plain(
        column
          ? t("draft-line-go-column", { line: String(target), column: String(column) })
          : t("draft-line-go", { line: String(target) }),
      ),
      run: () => {
        showText();
        document.goTo(target, column || 1);
      },
    },
  ];
}
