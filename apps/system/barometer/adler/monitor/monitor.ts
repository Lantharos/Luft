import { batch, createMemo, createSignal } from "@lantharos/adler";
import { settings } from "./settings.ts";
import type { Devices, Tick } from "./types.ts";

/** Ticks kept past the edge while the lines slide. */
const SLIDING = 4;

export const [devices, setDevices] = createSignal<Devices | null>(null);
export const [ticks, setTicks] = createSignal<Tick[]>([]);
/** How many ticks ever arrived. */
export const [count, setCount] = createSignal(0);

export const points = createMemo(() => Math.round((settings().history * 1000) / settings().interval) + 1);
export const latest = () => ticks().at(-1);

export function arrive(received: Tick[]) {
  batch(() => {
    const last = latest()?.time ?? 0;
    const next = received.filter(({ time }) => time > last);
    setTicks((before) => [...before, ...next].slice(-points() - SLIDING));
    setCount((count) => count + next.length);
  });
}

export const byId = <T extends { id: string }>(list: readonly T[] | undefined, id: string) =>
  list?.find((item) => item.id === id);
