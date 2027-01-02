import { createMemo } from "@lantharos/adler";
import { localized, t } from "@lantharos/kontur";
import { count, memory, percent, processorTime, rate, size } from "../format.ts";
import { devices, latest } from "../monitor/monitor.ts";
import type { Usage } from "../monitor/rows.ts";
import { change, ready, settings, type Sort } from "../monitor/settings.ts";

export interface Row extends Usage {
  name: string;
  pid?: number;
  user?: string;
  command?: string;
  started?: number;
}

export interface Column {
  id: string;
  label: string;
  width: number;
  /** Text goes to the left, and is sorted from A to Z first. */
  words?: boolean;
  /** Left empty for an app, as only its processes have one. */
  own?: boolean;
  value: (row: Row) => number | string;
  text: (row: Row) => string;
  /** How much of the computer it takes, between 0 and 1. */
  weight?: (row: Row) => number;
}

const states: Record<string, string> = {
  R: "running",
  S: "sleeping",
  D: "waiting",
  T: "stopped",
  t: "traced",
  Z: "zombie",
  I: "idle",
  X: "dead",
};

const BUSY_DRIVE = 100e6;
const cores = () => devices()?.cpu.logical ?? 1;
const quiet = (value: number, format: (value: number) => string) => (value > 0 ? format(value) : "");
const clock = localized((_, language) => new Intl.DateTimeFormat(language, { timeStyle: "short" }));
const heavy = (value: number, much: number) => Math.min(1, value / much);

/** How much of the processor something uses, of one core or all of them. */
export const processorUse = (cpu: number) => percent(settings().normalizeCpu ? cpu / cores() : cpu, 1);

const defined: (Omit<Column, "label"> & { name?: string })[] = [
  { id: "pid", width: 84, own: true, value: (row) => row.pid ?? 0, text: (row) => String(row.pid ?? "") },
  { id: "user", width: 104, words: true, own: true, value: (row) => row.user ?? "", text: (row) => row.user ?? "" },
  {
    id: "cpu",
    width: 84,
    value: (row) => row.cpu,
    text: (row) => processorUse(row.cpu),
    weight: (row) => heavy(row.cpu / cores(), 40),
  },
  {
    id: "memory",
    width: 92,
    value: (row) => row.memory,
    text: (row) => memory(row.memory),
    weight: (row) => heavy(row.memory, (latest()?.memory.total ?? 1) * 0.25),
  },
  {
    id: "read",
    width: 92,
    value: (row) => row.read,
    text: (row) => quiet(row.read, rate),
    weight: (row) => heavy(row.read, BUSY_DRIVE),
  },
  {
    id: "write",
    width: 92,
    value: (row) => row.write,
    text: (row) => quiet(row.write, rate),
    weight: (row) => heavy(row.write, BUSY_DRIVE),
  },
  {
    id: "readTotal",
    name: "read-total",
    width: 92,
    value: (row) => row.readTotal,
    text: (row) => quiet(row.readTotal, size),
  },
  {
    id: "writeTotal",
    name: "write-total",
    width: 92,
    value: (row) => row.writeTotal,
    text: (row) => quiet(row.writeTotal, size),
  },
  {
    id: "gpu",
    width: 72,
    value: (row) => row.gpu,
    text: (row) => quiet(row.gpu, percent),
    weight: (row) => heavy(row.gpu, 60),
  },
  { id: "vram", width: 112, value: (row) => row.vram, text: (row) => quiet(row.vram, memory) },
  { id: "encoder", width: 76, value: (row) => row.encoder, text: (row) => quiet(row.encoder, percent) },
  { id: "decoder", width: 76, value: (row) => row.decoder, text: (row) => quiet(row.decoder, percent) },
  {
    id: "time",
    width: 118,
    own: true,
    value: (row) => row.userTime + row.systemTime,
    text: (row) => processorTime(row.userTime + row.systemTime),
  },
  { id: "threads", width: 76, value: (row) => row.threads, text: (row) => count(row.threads) },
  { id: "nice", width: 76, own: true, value: (row) => row.nice, text: (row) => String(row.nice) },
  {
    id: "state",
    width: 92,
    words: true,
    own: true,
    value: (row) => row.state,
    text: (row) => (states[row.state] ? t(`barometer-state-${states[row.state]}`) : row.state),
  },
  {
    id: "started",
    width: 92,
    own: true,
    value: (row) => row.started ?? 0,
    text: (row) => (row.started ? clock().format(row.started * 1000) : ""),
  },
  {
    id: "command",
    width: 280,
    words: true,
    own: true,
    value: (row) => row.command ?? "",
    text: (row) => row.command ?? "",
  },
];

export const all: Column[] = defined.map((column) => ({
  ...column,
  label: t(`barometer-column-${column.name ?? column.id}`),
}));

export function toggleColumn(id: string) {
  const { columns } = settings();
  change({ columns: columns.includes(id) ? columns.filter((other) => other !== id) : [...columns, id] });
}

export const shown = createMemo(() => (ready() ? all.filter(({ id }) => settings().columns.includes(id)) : []));

const collators = localized((_, language) => new Intl.Collator(language, { numeric: true, sensitivity: "base" }));

export function compare({ column: id, direction }: Sort) {
  const column = all.find((column) => column.id === id);
  const turn = direction === "ascending" ? 1 : -1;
  const collator = collators();
  return (a: Row, b: Row) => {
    const byName = collator.compare(a.name, b.name);
    if (!column) return byName * turn;
    const [left, right] = [column.value(a), column.value(b)];
    const order =
      typeof left === "number" && typeof right === "number"
        ? left - right
        : collator.compare(String(left), String(right));
    return order * turn || byName;
  };
}

export function sortedBy(current: Sort, id: string): Sort {
  if (current.column === id)
    return { column: id, direction: current.direction === "ascending" ? "descending" : "ascending" };
  const column = all.find((column) => column.id === id);
  return { column: id, direction: column && !column.words ? "descending" : "ascending" };
}
