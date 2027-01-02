import { batch, createEffect, createMemo, createSignal, quit, untrack, type Accessor } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { ended, request, status, type Launch } from "../sessions.ts";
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

const known = feed<{ home: string; shells: string[]; defaultShell: string }>("terminal.system");
export const system = () => known()!;

const launches = feed<(Launch & { count: number })[]>("terminal.launches");
/** Whether everything that is needed to show terminals is here. */
export const ready = createMemo(() => launches() !== undefined);

const [tabs, setTabs] = createSignal<readonly Tab[]>([]);
const [current, setCurrent] = createSignal<Tab | undefined>(undefined);
const [finding, find] = createSignal<number | null>(null);
const [room, setRoom] = createSignal<Box>({ x: 0, y: 0, width: 0, height: 0 });
export { current, find, finding, setRoom, tabs };

const starts = new Map<number, Launch>();
let last = 0;

function pane(launch: Launch) {
  const id = ++last;
  starts.set(id, launch);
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

const here = (): Launch => {
  const tab = current();
  return { directory: tab ? directory(tab.pane()) : null, command: null };
};

export function openTab(launch = here()) {
  const tab = createTab({ id: pane(launch) });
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

function closeNow(ids: number[]) {
  batch(() => {
    for (const id of ids) {
      post("terminal.close", id);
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

const busy = feed<{ count: number; programs: string[] }>("terminal.busy");
let asked = 0;
let answer: ((programs: string[]) => void) | undefined;
createEffect(() => {
  const reply = busy();
  if (reply?.count === asked) untrack(() => answer?.(reply.programs));
});

/** Closes terminals, after asking when programs still run in them. */
export function close(ids: number[], ask: (programs: string[], close: () => void) => void) {
  answer = (programs) => (programs.length ? ask(programs, () => closeNow(ids)) : closeNow(ids));
  post("terminal.closing", { count: ++asked, ids });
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

/** Opens what was open before or what was asked for, now and whenever something else asks for more. */
export function begin() {
  const restored = feed<{ tabs: Kept[]; active: number }>("window.restored")();
  let opened = 0;
  if (restored?.tabs.length) {
    const all = restored.tabs.map((tab) => createTab(again(tab)));
    setTabs(all);
    setCurrent(all[restored.active] ?? all[0]);
    opened = 1;
  }
  createEffect(() => {
    const asked = launches()!.filter(({ count }) => count > opened);
    untrack(() => {
      for (const { count, ...launch } of asked) {
        opened = count;
        openTab(launch);
      }
    });
  });
  createEffect(() => {
    const over = ended();
    if (over.length) untrack(() => closeNow(over));
  });
  createEffect(() => {
    const all = tabs();
    if (all.length)
      post("window.keep", { tabs: all.map((tab) => kept(tab.layout())), active: all.indexOf(current()!) });
  });
  const shown = feed<{ id: number }>("terminal.show");
  createEffect(() => {
    const id = shown()?.id;
    if (id !== undefined) untrack(() => show(id));
  });
}

/** Sends something to the terminal that is typed in. */
export function tell(kind: string, rest?: object) {
  request(current()!.pane(), kind, rest);
}
