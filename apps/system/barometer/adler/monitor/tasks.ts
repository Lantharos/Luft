import { createSignal } from "@lantharos/adler";
import type { Process } from "./rows.ts";
import type { AppInfo, Entry } from "./types.ts";

export const [entries, setEntries] = createSignal<Entry[] | null>(null);
export const [processes, setProcesses] = createSignal<Process[]>([]);
export const [owners, setOwners] = createSignal<ReadonlyMap<string, AppInfo>>(new Map());
