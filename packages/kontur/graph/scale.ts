import type { DrawnLine } from "@lantharos/adler";

const ROUND = [1, 2, 2.5, 5, 10];

function roundUp(value: number) {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  return ROUND.find((step) => value / magnitude <= step)! * magnitude;
}

/** A round number a little above a value, for the top of a graph. Amounts of memory are round in steps of 1024. */
export function ceilingOf(value: number, floor: number, binary = false) {
  const target = Math.max(value * 1.08, floor);
  if (!binary) return roundUp(target);
  const unit = 1024 ** Math.max(0, Math.floor(Math.log(target) / Math.log(1024)));
  return unit * roundUp(target / unit);
}

/** The highest value among the newest ones of every line. */
export function peakOf(lines: DrawnLine[], points: number) {
  let highest = 0;
  for (const { values } of lines)
    for (let index = Math.max(0, values.length - points); index < values.length; index++)
      highest = Math.max(highest, values[index] ?? 0);
  return highest;
}
