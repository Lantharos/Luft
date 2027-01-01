import { createMemo } from "@lantharos/adler";
import { volumeName } from "../format.ts";
import { drives, volumesOf } from "./drives.ts";
import { held, type Place } from "./held.ts";
import type { PartitionTable } from "./types.ts";

/** A partition someone copied, to paste into free space. */
export interface Copied {
  block: string;
  place: Place;
  /** What the drive it’s on is called. */
  drive: string;
  title: string;
  table: PartitionTable | null;
  type: string | null;
  /** What its partition is called, which is apart from the label of what’s on it. */
  name: string;
  label: string;
  size: number;
  used: number | null;
  filesystem: string;
  usage: string;
}

/** What was copied as it is now, for as long as it’s there. */
export const copied = createMemo<Copied | null>(() => {
  const source = held();
  const from = source && drives().find(({ block }) => block === source.table);
  const volume = from && volumesOf(from).find(({ offset, uuid }) => offset === source.offset && uuid === source.uuid);
  if (!volume) return null;
  const { block, offset, label, size, used, fsType: filesystem, usage, partitionType: type, partitionName: name } = volume;
  const place = { table: from.block, offset };
  return { block, place, drive: from.name, table: from.table, type, name, title: volumeName(volume), label, size, used, filesystem, usage };
});
