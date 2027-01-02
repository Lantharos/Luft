import type { DayCounts } from "../commands.ts";

const DAY_MS = 86_400_000;

/** Every one of the last `count` days, with nothing on the days the store has no row for. */
export function everyDay(days: DayCounts[], count: number): DayCounts[] {
  const known = new Map(days.map((day) => [day.day, day]));
  const today = Math.floor(Date.now() / DAY_MS);
  return Array.from({ length: count }, (_, index) => {
    const day = new Date((today - count + 1 + index) * DAY_MS).toISOString().slice(0, 10);
    return known.get(day) ?? { day, installs: 0, updates: 0 };
  });
}

export function path(points: [number, number][]) {
  return points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
}
