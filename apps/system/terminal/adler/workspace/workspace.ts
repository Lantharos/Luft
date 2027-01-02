import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  keep,
  quit,
  restored,
  untrack,
  type Accessor,
} from "@lantharos/adler";
import { closeTerminal, firstOpening, onNoticeClicked, onOpened, type Opening } from "../commands.ts";
import { ended, status } from "../sessions.ts";
import { beside, moved, panesOf, place, split, without, type Box, type Layout } from "./layout.ts";

export interface Tab {
  key: number;
  layout: Accessor<Layout>;
  arrange: (layout: Layout) => void;
  /** The pane that is typed in, or was last. */
  pane: Accessor<number>;
  focus: (id: number) => void;
}

/** What a tab comes back with: a folder for every pane. */
type Kept = { directory: string | null } | { split: "row" | "column"; at: number; first: Kept; second: Kept };

const [tabs, setTabs] = createSignal<readonly Tab[]>([]);
const [current, setCurrent] = createSignal<Tab | undefined>(undefined);
const [finding, find] = createSignal<number | null>(null);
const [room, setRoom] = createSignal<Box>({ x: 0, y: 0, width: 0, height: 0 });
export { current, find, finding, setRoom, tabs };

const starts = new Map<number, Opening>();
let last = 0;

function pane(opening: Opening) {
  const id = ++last;
  starts.set(id, opening);
  return id;
}

/** What to run in a terminal that isn’t started yet. */
export function start(id: number) {
  return starts.get(id)!;
}

export function directory(id: number) {
  return status(id, "directory")() ?? starts.get(id)?.directory ?? null;
}

function createTab(layout: Layout): Tab {
  const [shown, arrange] = createSignal(layout);
  const [focused, focus] = createSignal(panesOf(layout)[0]!);
  return { key: ++last, layout: shown, arrange, pane: focused, focus };
}

const here = (): Opening => {
  const tab = current();
  return { directory: tab ? directory(tab.pane()) : null, command: null };
};

export function openTab(opening = here()) {
  const tab = createTab({ id: pane(opening) });
  batch(() => {
    setTabs((all) => all.toSpliced(all.indexOf(current()!) + 1 || all.length, 0, tab));
    setCurrent(tab);
  });
}

export function selectTab(tab: Tab | undefined) {
  if (tab) setCurrent(tab);
}

export function stepTab(by: number) {
  const all = tabs();
  selectTab(all[(all.indexOf(current()!) + by + all.length) % all.length]);
}

export function moveTab(tab: Tab, to: number) {
  setTabs((all) => all.toSpliced(all.indexOf(tab), 1).toSpliced(to, 0, tab));
}

export function shiftTab(by: number) {
  const at = tabs().indexOf(current()!) + by;
  if (at >= 0 && at < tabs().length) moveTab(current()!, at);
}

export const placed = createMemo(() => {
  const tab = current();
  return tab ? place(tab.layout(), room()) : { panes: [], dividers: [] };
});

export function splitPane(by: "row" | "column") {
  const tab = current()!;
  const added = pane(here());
  batch(() => {
    tab.arrange(split(tab.layout(), tab.pane(), by, added, ++last));
    tab.focus(added);
  });
}

export function moveDivider(key: number, at: number) {
  const tab = current()!;
  tab.arrange(moved(tab.layout(), key, at));
}

export function focusBeside(key: string) {
  const tab = current()!;
  const next = beside(placed().panes, tab.pane(), key);
  if (next !== undefined) tab.focus(next);
}

/** Shows a terminal, whichever tab it’s in. */
export function show(id: number) {
  const tab = tabs().find((tab) => panesOf(tab.layout()).includes(id));
  if (!tab) return;
  batch(() => {
    setCurrent(tab);
    tab.focus(id);
  });
}

/** Closes terminals, whatever runs in them, and the window with the last one. */
export function close(ids: number[]) {
  batch(() => {
    for (const id of ids) {
      void closeTerminal(id);
      starts.delete(id);
      if (finding() === id) find(null);
      const tab = tabs().find((tab) => panesOf(tab.layout()).includes(id));
      if (!tab) continue;
      const rest = without(tab.layout(), id);
      if (rest) {
        const next = panesOf(rest);
        tab.arrange(rest);
        if (!next.includes(tab.pane())) tab.focus(next[0]!);
        continue;
      }
      const at = tabs().indexOf(tab);
      setTabs((all) => all.toSpliced(at, 1));
      if (current() === tab) setCurrent(tabs()[Math.min(at, tabs().length - 1)]);
    }
  });
  if (!tabs().length) quit();
}

export const everyPane = () => tabs().flatMap((tab) => panesOf(tab.layout()));

function kept(layout: Layout): Kept {
  if ("id" in layout) return { directory: directory(layout.id) };
  return { split: layout.split, at: layout.at, first: kept(layout.first), second: kept(layout.second) };
}

function again(kept: Kept): Layout {
  if (!("split" in kept)) return { id: pane({ directory: kept.directory, command: null }) };
  return { key: ++last, split: kept.split, at: kept.at, first: again(kept.first), second: again(kept.second) };
}

/** Opens what was open before or what was asked for, and whatever else is asked for from then on. */
export function begin() {
  const before = restored<{ tabs: Kept[]; active: number }>();
  if (before?.tabs.length) {
    const all = before.tabs.map((tab) => createTab(again(tab)));
    setTabs(all);
    setCurrent(all[before.active] ?? all[0]);
  } else openTab(firstOpening());
  onOpened(openTab);
  onNoticeClicked(show);
  createEffect(() => {
    const over = ended();
    if (over.length) untrack(() => close(over));
  });
  keep(() => ({ tabs: tabs().map((tab) => kept(tab.layout())), active: tabs().indexOf(current()!) }));
}
