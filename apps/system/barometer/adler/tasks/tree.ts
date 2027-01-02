import { createMemo, createSignal } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import type { Process } from "../monitor/rows.ts";
import { settings } from "../monitor/settings.ts";
import { entries, owners, processes } from "../monitor/tasks.ts";
import type { Entry, Group } from "../monitor/types.ts";
import { stopping } from "./actions.tsx";
import { compare, type Row } from "./columns.ts";

export type Note = "stopping" | "unresponsive" | "paused";

interface Shared {
  key: string;
  title: string;
}

/** A line of the list. */
export type Line =
  | (Shared & { kind: "group"; group: Group; open: boolean; count: number })
  | (Shared & { kind: "app"; entry: Entry; row: Row; open: boolean; note?: Note })
  | (Shared & { kind: "window"; entry: Entry; note?: Note })
  | (Shared & { kind: "process"; process: Process; icon: string | null; row: Row; inside: boolean; note?: Note });

const GROUPS = ["apps", "background", "system"] as const;

export const [query, search] = createSignal("");
export const [opened, setOpened] = createSignal<ReadonlySet<string>>(new Set());
export const [folded, setFolded] = createSignal<ReadonlySet<Group>>(new Set(["system"]));

function toggled<T>(all: ReadonlySet<T>, one: T): ReadonlySet<T> {
  const next = new Set(all);
  if (!next.delete(one)) next.add(one);
  return next;
}

export const toggleGroup = (group: Group) => setFolded((all) => toggled(all, group));

export function toggle(line: Line) {
  if (line.kind === "group") toggleGroup(line.group);
  else if (line.kind === "app") setOpened((all) => toggled(all, line.entry.key));
}

/** What a line is folded under. */
export function parentOf(line: Line): Line | undefined {
  if (line.kind === "group") return;
  const above = lines().slice(0, lines().indexOf(line));
  return above.findLast(({ kind }) => kind === (line.kind === "app" ? "group" : "app"));
}

const has = (text: string, needle: string) => text.toLowerCase().includes(needle);
const matches = ({ name, command, user, pid }: Process, needle: string) =>
  has(name, needle) || has(command, needle) || has(user, needle) || String(pid) === needle;

const processLine = (process: Process, icon: string | null, inside: boolean): Line => ({
  kind: "process",
  key: `process:${process.pid}`,
  title: process.name,
  process,
  icon,
  row: process,
  inside,
  note: stopping().has(`process:${process.pid}`) ? "stopping" : process.state === "T" ? "paused" : undefined,
});

function noteOf({ key, responding, paused }: Entry): Note | undefined {
  if (stopping().has(`app:${key}`)) return "stopping";
  if (!responding) return "unresponsive";
  return paused ? "paused" : undefined;
}

function everything(needle: string): Line[] {
  const apps = owners();
  const owner = ({ app }: Process) => apps.get(app ?? "");
  return processes()
    .filter((process) => !needle || matches(process, needle) || has(owner(process)?.name ?? "", needle))
    .sort(compare(settings().sort))
    .map((process) => processLine(process, owner(process)?.icon ?? null, false));
}

function grouped(needle: string): Line[] {
  const order = compare(settings().sort);
  const members = Map.groupBy(processes(), ({ app }) => app ?? "");
  const lines: Line[] = [];
  for (const group of GROUPS) {
    const found = entries()!.flatMap((entry) => {
      if (entry.group !== group) return [];
      const named = !needle || has(entry.name, needle);
      const inside = (members.get(entry.key) ?? []).filter((process) => named || matches(process, needle));
      if (!named && !inside.length) return [];
      const row = { ...entry, nice: 0, state: "", userTime: 0, systemTime: 0 };
      return [{ entry, row, inside, open: !named || opened().has(entry.key) }];
    });
    if (!found.length) continue;
    const open = !!needle || !folded().has(group);
    lines.push({ kind: "group", key: group, title: t(`barometer-group-${group}`), group, open, count: found.length });
    if (!open) continue;
    for (const { entry, row, inside, open } of found.sort((a, b) => order(a.row, b.row))) {
      lines.push({ kind: "app", key: `app:${entry.key}`, title: entry.name, entry, row, open, note: noteOf(entry) });
      if (!open) continue;
      entry.windows.forEach(({ title, responding }, index) => {
        if (!has(entry.name, needle) && !has(title, needle)) return;
        lines.push({
          kind: "window",
          key: `window:${entry.key}:${index}`,
          title: title || entry.name,
          entry,
          note: responding ? undefined : "unresponsive",
        });
      });
      for (const process of inside.sort(order)) lines.push(processLine(process, entry.icon, true));
    }
  }
  return lines;
}

export const lines = createMemo(() => {
  if (!entries()) return [];
  const needle = query().trim().toLowerCase();
  return settings().flat ? everything(needle) : grouped(needle);
});
