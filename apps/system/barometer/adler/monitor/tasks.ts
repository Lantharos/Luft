import { createSignal } from "@lantharos/adler";
import { onMeasured, type AppInfo, type Catalog, type Entry, type ProcessEntry } from "../commands.ts";
import { decode, type Process } from "./rows.ts";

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

onMeasured(({ entries, catalog, rows }) => {
  if (catalog) follow(catalog);
  if (entries) setEntries(entries);
  if (rows) setProcesses(decode(rows, known));
});

export const entryOf = (key: string) => entries()?.find((entry) => entry.key === key);
export const processOf = (pid: number) => processes().find((process) => process.pid === pid);
