import { batch, createEffect, createSignal } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { decode, type Process } from "./rows.ts";
import type { AppInfo, Catalog, Entry, ProcessEntry } from "./types.ts";

/** What arrives about tasks. A part that’s missing stays as it was. */
interface Tasks {
  entries?: Entry[];
  catalog?: Catalog;
  rows?: number[];
}

export const [entries, setEntries] = createSignal<Entry[] | null>(null);
/** The processes of the apps that are unfolded, or all of them in one list and while searching. */
export const [processes, setProcesses] = createSignal<Process[]>([]);
export const [owners, setOwners] = createSignal<ReadonlyMap<string, AppInfo>>(new Map());

const known = new Map<number, ProcessEntry>();

function follow({ added, removed, apps }: Catalog) {
  for (const pid of removed) known.delete(pid);
  for (const entry of added) known.set(entry.pid, entry);
  if (apps.length) setOwners((before) => new Map([...before, ...apps.map((app) => [app.key, app] as const)]));
  if (removed.length) setProcesses((all) => all.filter(({ pid }) => known.has(pid)));
}

const tasks = feed<Tasks>("barometer.tasks");
createEffect(() => {
  const arrived = tasks();
  if (!arrived) return;
  batch(() => {
    if (arrived.catalog) follow(arrived.catalog);
    if (arrived.entries) setEntries(arrived.entries);
    if (arrived.rows) setProcesses(decode(arrived.rows, known));
  });
});

export const entryOf = (key: string) => entries()?.find((entry) => entry.key === key);
export const processOf = (pid: number) => processes().find((process) => process.pid === pid);
