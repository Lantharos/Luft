import { batch, createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { settings } from "./settings.ts";
import type { Devices, Tick, Wait } from "./types.ts";

/** Ticks kept past the edge while the lines slide. */
const SLIDING = 4;

export const devices = feed<Devices>("barometer.devices");
/** The apps and services that waited for a drive, the most affected first. */
export const waits = createMemo(() => feed<Wait[]>("barometer.waits")() ?? []);
export const [ticks, setTicks] = createSignal<Tick[]>([]);
/** How many ticks ever arrived. */
export const [count, setCount] = createSignal(0);

export const points = () => Math.round((settings().history * 1000) / settings().interval) + 1;
export const latest = () => ticks().at(-1);

const tick = feed<Tick>("barometer.tick");
createEffect(() => {
  const arrived = tick();
  if (!arrived) return;
  const kept = untrack(points) + SLIDING;
  batch(() => {
    setTicks((before) => [...before, arrived].slice(-kept));
    setCount((count) => count + 1);
  });
});

export const byId = <T extends { id: string }>(list: readonly T[] | undefined, id: string) =>
  list?.find((item) => item.id === id);
