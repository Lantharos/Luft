import {
  batch,
  createDocument,
  createEffect,
  createMemo,
  createRoot,
  createSignal,
  untrack,
  type Accessor,
  type TextDocument,
} from "@lantharos/adler";
import { closeDocuments, files, type File } from "../commands.ts";

/** A document that is open, and its file. */
export interface Open {
  document: TextDocument;
  file: Accessor<File>;
}

/** What a tab shows: a document, or what there is to open while it has none. */
export interface Tab {
  key: number;
  open: Open | null;
  drop: () => void;
}

let keys = 0;
const empty = (): Tab => ({ key: ++keys, open: null, drop: () => {} });

const fileOf = (document: number) => files().find((file) => file.document === document);

const holding = (number: number): Tab =>
  createRoot((drop) => {
    let known = untrack(() => fileOf(number))!;
    const file = createMemo(() => (known = fileOf(number) ?? known));
    return { key: ++keys, open: { document: createDocument(number), file }, drop };
  });

export const [tabs, setTabs] = createSignal<Tab[]>([]);
/** The tab in front. There is none until what was open the last time is there. */
export const [current, select] = createSignal<Tab | null>(null);
export const opened = () => current()?.open ?? null;
export const openTabs = () => tabs().filter(({ open }) => open);

export const isChanged = ({ open }: Tab) => !!open && (open.document.state().changed || open.file().recast);
export const at = (path: string) => tabs().find(({ open }) => open?.file().path === path);

const holds = (number: number) => tabs().find(({ open }) => open?.document.id === number);

/** Gives documents a tab each, the first in place of an empty one in front, and shows one of them. */
export function put(documents: number[], shown = documents.at(-1)) {
  const fresh = documents.filter((number) => !holds(number)).map(holding);
  const here = current();
  batch(() => {
    if (fresh.length) {
      const index = here ? tabs().indexOf(here) : -1;
      const place = here?.open ? index + 1 : Math.max(0, index);
      setTabs(tabs().toSpliced(place, here && !here.open ? 1 : 0, ...fresh));
    }
    const wanted = shown === undefined ? undefined : holds(shown);
    if (wanted) select(wanted);
    else if (!tabs().length) newTab();
  });
}

export function newTab() {
  const spare = tabs().find(({ open }) => !open) ?? empty();
  batch(() => {
    if (!tabs().includes(spare)) setTabs([...tabs(), spare]);
    select(spare);
  });
}

/** Takes tabs away with whatever wasn’t saved in them. */
export function remove(gone: Tab[]) {
  const before = tabs();
  const rest = before.filter((tab) => !gone.includes(tab));
  if (!rest.length) rest.push(empty());
  batch(() => {
    setTabs(rest);
    const here = current();
    if (!here || !rest.includes(here)) {
      const index = before.slice(0, before.indexOf(here!)).filter((tab) => rest.includes(tab)).length;
      select(rest[Math.min(index, rest.length - 1)]!);
    }
  });
  const documents = gone.flatMap(({ open }) => (open ? [open.document.id] : []));
  for (const { drop } of gone) drop();
  if (documents.length) void closeDocuments(documents);
}

export function step(by: 1 | -1) {
  const index = tabs().indexOf(current()!);
  select(tabs().at((index + by) % tabs().length)!);
}

/** Lets go of tabs whose document closed by itself, such as when another was saved over its file. */
export function followDocuments() {
  createEffect(() => {
    const known = new Set(files().map(({ document }) => document));
    untrack(() => {
      const gone = tabs().filter(({ open }) => open && !known.has(open.document.id));
      if (gone.length) remove(gone);
    });
  });
}
