import type { Drive } from "../commands.ts";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function renewed(old: Drive, now: Drive): Drive {
  const segments = now.segments.map((part) => old.segments.find((each) => same(each, part)) ?? part);
  return { ...now, segments };
}

/** Hands back the drives and partitions that are as they were, so that only what changed is drawn again. */
export function keep(before: Drive[], now: Drive[]) {
  const drives = now.map((drive) => {
    const old = before.find(({ id }) => id === drive.id);
    if (!old) return drive;
    return same(old, drive) ? old : renewed(old, drive);
  });
  return drives.length === before.length && drives.every((drive, index) => drive === before[index]) ? before : drives;
}
