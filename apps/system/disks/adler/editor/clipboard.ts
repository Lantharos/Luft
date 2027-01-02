import { untrack } from "@lantharos/adler";
import { bytes, t } from "@lantharos/kontur";
import { isProtected, volumeName } from "../format.ts";
import { current } from "../map/pieces.ts";
import { copied, type Copied } from "../state/copied.ts";
import { drive, editing, volumeOf } from "../state/drives.ts";
import { hold } from "../state/held.ts";
import { typeFor } from "../state/partitionTypes.ts";
import type { Drive, Volume } from "../state/types.ts";
import { notify } from "../state/work.ts";
import { alignUp, creatable, gaps, layoutOf, type Span } from "./model.ts";
import { layout, newKey, push, select } from "./plan.ts";
import { startEditing } from "./start.ts";

export const copyable = (volume: Volume) =>
  !isProtected(volume) &&
  !volume.encryption &&
  volume.usage === "filesystem";

export function copy(drive: Drive, volume: Volume) {
  hold({ table: drive.block, offset: volume.offset, uuid: volume.uuid, size: volume.size });
  notify({ title: t("disks-copied", { name: volumeName(volume) }), icon: "copy" });
}

export const fits = ({ size }: Copied, room: Span) => room.size >= alignUp(size);

const needs = ({ title, size }: Copied) => t("disks-paste-needs", { name: title, size: bytes(size) });
/** Why what was copied can’t go in some free space, if it can’t. */
export const tooBig = (room: Span) => {
  const source = copied();
  return source && !fits(source, room) ? needs(source) : null;
};

const planOf = (onto: Drive) => (editing() && layout()) || layoutOf(onto);

/** What was copied, as it’s going to be once the plan for a drive gets to it. */
export function sourceFor(onto: Drive): Copied | null {
  const source = copied();
  if (source?.place.table !== onto.block) return source;
  const part = planOf(onto)?.parts.find(({ key }) => key === source.block);
  return part && !part.replaced ? { ...source, size: part.size } : null;
}

/** Adds a copy to the plan for a drive, in the free space given or the roomiest there is. */
export function paste(onto: Drive, room?: Span) {
  const plan = untrack(() => planOf(onto));
  const source = untrack(() => sourceFor(onto));
  if (!plan || !source) return;
  const roomy = gaps(plan).toSorted((a, b) => b.size - a.size);
  const gap = (room && roomy.find(({ offset, size }) => offset < room.offset + room.size && room.offset < offset + size)) ?? roomy[0];
  const problem = !gap || !fits(source, gap) ? needs(source) : creatable(plan, gap);
  if (problem) return notify({ title: problem, icon: "triangle-alert" });
  notify(null);
  if (!startEditing(onto)) return;
  const key = newKey();
  const { label, filesystem } = source;
  push({
    kind: "create",
    key,
    offset: gap!.offset,
    size: alignUp(source.size),
    filesystem,
    label,
    type: (source.table === onto.table && source.type) || typeFor(onto.table!, filesystem),
    name: onto.table === "gpt" ? source.name : "",
    flags: [],
    source,
  });
  select(key);
}

export function copyPicked() {
  const volume = volumeOf(untrack(current)?.key ?? "");
  if (volume && copyable(volume)) copy(untrack(drive)!, volume);
}

export function pasteHere() {
  const shown = untrack(drive);
  const piece = untrack(current);
  if (shown && !shown.readOnly) paste(shown, piece && piece.name === null ? piece : undefined);
}
