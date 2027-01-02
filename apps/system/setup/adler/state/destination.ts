import { createMemo, createSignal, untrack } from "@lantharos/adler";
import type { Drive, Space, Target } from "../commands.ts";
import { survey } from "./install.ts";

const GIB = 1024 ** 3;
/** How much of Windows’ space Luft asks for at first. */
const SHARE = 0.4;

/** Where on a drive Luft goes: the room Meet Luft made, next to Windows, in free space, or all over it. */
export type Way = "room" | "beside" | "free" | "whole";

const space = () => survey()?.meet?.space ?? null;
const isRoom = (drive: Drive, { offset }: Space) => survey()?.meet?.drive === drive.block && space()?.offset === offset;
/** The free space on a drive that Meet Luft didn’t make for Luft already. */
export const freeOn = (drive: Drive) => drive.free.filter((free) => !isRoom(drive, free));

function waysOnto(drive: Drive): Way[] {
  if (drive.blocked) return [];
  const empty = !drive.partitions && !drive.removable;
  const offered: [Way, boolean][] = [
    ["room", survey()!.meet?.drive === drive.block && !!space()],
    ["beside", !!drive.windows && !space()],
    ["free", !empty && freeOn(drive).length > 0],
    ["whole", !drive.removable && !drive.meet],
  ];
  return offered.filter(([, here]) => here).map(([way]) => way);
}

const smallest = (drive: Drive) => survey()!.smallestSystem + drive.startupSpace;

/** Why Windows can’t make room on a drive. */
export function stuck({ windows, ...drive }: Drive) {
  if (!windows) return null;
  return windows.blocked ?? (windows.room < smallest({ windows, ...drive }) ? "full" : null);
}

/** How much more Windows would have to free for Luft to fit. */
export const missing = (drive: Drive) => Math.max(smallest(drive) - drive.windows!.room, GIB);

/** The drives with a way onto them, and the computer’s own ones without. */
export const drives = createMemo(() =>
  (survey()?.drives ?? []).filter((drive) => waysOnto(drive).length > 0 || (drive.blocked && !drive.removable)),
);

/** How little a way onto a drive changes, the least first. */
function disturbance(drive: Drive) {
  const [first] = waysOnto(drive);
  if (!first) return 9;
  if (first === "beside") return stuck(drive) ? 4 : 1;
  if (first === "whole") return drive.partitions ? 5 : 3;
  return first === "room" ? 0 : 2;
}

const [picked, pickDrive] = createSignal<string | null>(null);
const [preferred, prefer] = createSignal<Way | null>(null);
const [spot, pickSpot] = createSignal<number | null>(null);
const [asked, ask] = createSignal<number | null>(null);

export const drive = createMemo(() => {
  const all = drives();
  return (
    all.find(({ block }) => block === picked()) ?? all.toSorted((a, b) => disturbance(a) - disturbance(b))[0] ?? null
  );
});
export const ways = createMemo(() => (drive() ? waysOnto(drive()!) : []));
export const way = createMemo(() => ways().find((way) => way === preferred()) ?? ways()[0] ?? null);
export const pick = (block: string) => {
  pickDrive(block);
  pickSpot(null);
  ask(null);
};
export { pickSpot, prefer };

/** The free space Luft goes in. */
export const chosenSpace = createMemo(() => {
  const free = drive() ? freeOn(drive()!) : [];
  return free.find(({ offset }) => offset === spot()) ?? free.toSorted((a, b) => b.size - a.size)[0] ?? null;
});

/** How much Luft gets. */
export const luft = createMemo(() => {
  const onto = drive();
  if (!onto) return 0;
  switch (way()) {
    case "room":
      return space()!.size;
    case "free":
      return chosenSpace()!.size;
    case "beside": {
      const { size, room } = onto.windows!;
      const wanted = asked() ?? Math.round((size * SHARE) / GIB) * GIB;
      return Math.min(room, Math.max(smallest(onto), wanted));
    }
    default:
      return onto.size;
  }
});

/** Gives Luft this much of the space it shares with Windows. */
export const resize = (size: number) => ask(Math.round(size / GIB) * GIB);

/** Where Luft goes as things stand, unless nothing there can take it. */
export const target = createMemo((): Target | null => {
  const onto = drive();
  if (!onto || !way()) return null;
  const { block } = onto;
  switch (way()!) {
    case "room":
      return { kind: "free", drive: block, offset: space()!.offset };
    case "free":
      return { kind: "free", drive: block, offset: chosenSpace()!.offset };
    case "beside":
      return stuck(onto) ? null : { kind: "alongside", drive: block, size: luft() };
    case "whole":
      return { kind: "whole", drive: block };
  }
});

/** Whether installing erases something. */
export const erases = createMemo(() => way() === "whole" && drive()!.partitions > 0);
/** Whether Meet Luft made its room on a drive without Windows. */
export const roomElsewhere = () => untrack(() => !!survey()?.meet?.otherDrive);
