import { createSignal } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { notifyError } from "@lantharos/kontur";
import type { Host, Machine, State } from "../types.ts";
import { ask, onTold } from "./request.ts";

/** Every machine, once they’re known. */
export const [machines, setMachines] = createSignal<readonly Machine[] | undefined>(undefined);
export const failure = feed<string | null>("terrarium.failed");
export const retry = () => post("terrarium.follow", null);

onTold<Machine[]>("terrarium.machines", setMachines);
onTold<Machine>("terrarium.changed", (machine) =>
  setMachines((all = []) =>
    all.some(({ id }) => id === machine.id)
      ? all.map((each) => (each.id === machine.id ? machine : each))
      : [...all, machine],
  ),
);
onTold<string>("terrarium.removed", (id) => setMachines((all) => all?.filter((each) => each.id !== id)));

export const machineOf = (id: string | null | undefined) => machines()?.find((each) => each.id === id) ?? null;

const pictured = feed<string[]>("terrarium.pictures");
/** What its screen shows, or showed last, if it has been seen. */
export const pictureOf = (id: string) => (pictured()?.includes(id) ? "frame:machine:" + id : undefined);

export const agentOf = ({ origin }: Machine) => (origin.kind === "agent" ? origin.name : null);

/** Whether a machine has a screen to look at. */
export const isOn = (state: State) =>
  state === "running" || state === "paused" || state === "saving" || state === "stopping";
export const isResting = (state: State) => state === "off" || state === "asleep";

export const [host, setHost] = createSignal<Host>({ processors: 1, memoryMb: 1024, images: [], graphics: false });
export const refreshHost = () => ask<Host>("host").then(setHost, notifyError);
