import { batch, createMemo, createSignal } from "@lantharos/adler";
import { list, type Entry } from "../commands.ts";
import { parentOf } from "../names.ts";

export interface Shown extends Entry {
  depth: number;
}

export const [folder, setFolder] = createSignal<string | null>(null);
/** The folders in it whose files are in sight. */
export const [expanded, setExpanded] = createSignal<ReadonlySet<string>>(new Set());
/** The file to go to in the list, when one comes to the front. */
export const [pointed, point] = createSignal<string | null>(null);
const [contents, setContents] = createSignal<ReadonlyMap<string, Entry[]>>(new Map());

/** What is in sight of the folder. */
export const shown = createMemo(() => {
  const rows: Shown[] = [];
  const add = (path: string, depth: number) => {
    for (const entry of contents().get(path) ?? []) {
      rows.push({ ...entry, depth });
      if (entry.folder && expanded().has(entry.path)) add(entry.path, depth + 1);
    }
  };
  if (folder()) add(folder()!, 0);
  return rows;
});

/** Reads folders again. One that is gone has nothing in it. */
async function read(paths: string[]) {
  const found = await Promise.all(paths.map(async (path) => [path, await list(path).catch(() => [])] as const));
  setContents((known) => new Map([...known, ...found]));
}

export function showFolder(path: string, open: string[] = []) {
  batch(() => {
    setContents(new Map());
    setExpanded(new Set(open));
    setFolder(path);
  });
  void read([path, ...open]);
}

export function closeFolder() {
  setFolder(null);
  setExpanded(new Set());
}

/** Reads the folders again that changed, as far as they are in sight. */
export function refresh(changed: string[]) {
  const known = changed.filter((path) => path === folder() || expanded().has(path));
  if (known.length) void read(known);
}

export async function toggle(path: string) {
  const next = new Set(expanded());
  if (!next.delete(path)) {
    next.add(path);
    await read([path]);
  }
  setExpanded(next);
}

export const collapse = () => setExpanded(new Set());

/** Opens the folders around a file and goes to it, if it is in here. */
export async function reveal(path: string) {
  const root = folder();
  if (!root || !path.startsWith(root + "/")) return point(null);
  const around: string[] = [];
  for (let at = parentOf(path); at !== root; at = parentOf(at)) around.push(at);
  const hidden = around.filter((at) => !expanded().has(at));
  if (hidden.length) {
    await read(hidden);
    if (folder() === root) setExpanded((open) => new Set([...open, ...around]));
  }
  point(path);
}
