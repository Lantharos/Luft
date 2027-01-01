import { createMemo, createSignal } from "@lantharos/adler";
import { sample } from "./sample.ts";
import type { Machine, Snapshot } from "./types.ts";

export const [machines, setMachines] = createSignal<Machine[]>(sample);
const [openId, setOpenId] = createSignal<string | null>(null);
export const [showsSnapshots, showSnapshots] = createSignal(false);
/** Whether the machine has the keyboard and pointer. */
export const [inside, setInside] = createSignal(false);

export const open = createMemo(() => machines().find(({ id }) => id === openId()) ?? null);

export const change = (id: string, next: Partial<Machine>) =>
  setMachines(machines().map((each) => (each.id === id ? { ...each, ...next } : each)));

export const goHome = () => {
  setInside(false);
  showSnapshots(false);
  setOpenId(null);
};

/** Shows a machine, and starts or wakes it if it isn’t running. */
export function enterMachine({ id, state }: Machine) {
  if (state === "preparing") return;
  if (state !== "running") change(id, { state: "running" });
  setOpenId(id);
}

export function openSnapshots({ id }: Machine) {
  setOpenId(id);
  showSnapshots(true);
}

export function takeSnapshot({ id, picture, snapshots }: Machine, name: string) {
  const taken: Snapshot = { id: String(Date.now()), name, picture };
  change(id, { snapshots: [...snapshots, taken] });
}

export const remove = (id: string) => setMachines(machines().filter((each) => each.id !== id));
