import { createSignal, untrack } from "@lantharos/adler";
import { onMeasured, settings, type Tick, type Wait } from "../commands.ts";

/** Ticks kept past the edge while the lines slide. */
const SLIDING = 4;

/** The apps and services that waited for a drive, the most affected first. */
export const [waits, setWaits] = createSignal<Wait[]>([]);
export const [ticks, setTicks] = createSignal<Tick[]>([]);
/** How many ticks ever arrived. */
export const [count, setCount] = createSignal(0);

export const points = () => Math.round((settings().history * 1000) / settings().interval) + 1;
export const latest = () => ticks().at(-1);

onMeasured(({ tick, waits }) => {
  if (waits) setWaits(waits);
  if (!tick) return;
  const kept = untrack(points) + SLIDING;
  setTicks((before) => [...before, tick].slice(-kept));
  setCount((count) => count + 1);
});

export const byId = <T extends { id: string }>(list: readonly T[] | undefined, id: string) =>
  list?.find((item) => item.id === id);
