import { createSignal } from "@lantharos/adler";
import * as computer from "../commands.ts";
import { machines, pictured, type Host, type Machine, type State } from "../commands.ts";

export const machineOf = (id: string | null | undefined) => machines()?.find((each) => each.id === id) ?? null;

/** What its screen shows, or showed last, if it has been seen. */
export const pictureOf = (id: string) => (pictured().includes(id) ? "frame:machine:" + id : undefined);

export const agentOf = ({ origin }: Machine) => (origin.kind === "agent" ? origin.name : null);

/** Whether a machine has a screen to look at. */
export const isOn = (state: State) =>
  state === "running" || state === "paused" || state === "saving" || state === "stopping";
export const isResting = (state: State) => state === "off" || state === "asleep";

export const [host, setHost] = createSignal<Host>({ processors: 1, memoryMb: 1024, images: [], graphics: false });
export const refreshHost = async () => setHost(await computer.host());
