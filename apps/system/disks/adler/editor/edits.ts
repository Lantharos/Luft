import type { Drive } from "../state/types.ts";
import { end, gaps, layoutOf, type Part, type Span } from "./model.ts";
import { newKey, push, select } from "./plan.ts";
import { startEditing } from "./start.ts";

const sameFlags = (a: number[], b: number[]) => a.length === b.length && a.every((bit) => b.includes(bit));

export function place(part: Part, offset: number, size: number) {
	if (offset === part.offset && size === part.size) return;
	push({ kind: 'place', key: part.key, offset, size });
}

export function create(gap: Span, filesystem: string) {
	const key = newKey();
	push({ kind: 'create', key, offset: gap.offset, size: gap.size, filesystem, label: '', type: '', name: '', flags: [] });
	select(key);
}

/** What a new partition on a drive starts out as. */
export const usual = ({ removable }: Drive) => (removable ? "exfat" : "ext4");

/** Starts editing a drive with a new partition in its free space. */
export function createAt(drive: Drive, room: Span) {
  const gap = gaps(layoutOf(drive)!).find((gap) => gap.offset < end(room) && room.offset < end(gap));
  if (startEditing(drive) && gap) create(gap, usual(drive));
}

export const remove = (part: Part) => push({ kind: 'delete', key: part.key });

export function format(part: Part, filesystem: string) {
	push({ kind: 'format', key: part.key, filesystem, label: filesystem === 'swap' ? '' : part.label });
}

export function rename(part: Part, label: string) {
	if (label !== part.label) push({ kind: 'change', key: part.key, label });
}

export function retype(part: Part, type: string) {
	if (type !== part.type) push({ kind: 'change', key: part.key, type });
}

export function renamePartition(part: Part, name: string) {
	if (name !== part.name) push({ kind: 'change', key: part.key, name });
}

export function setFlag(part: Part, bit: number, on: boolean) {
	const flags = on ? [...part.flags, bit] : part.flags.filter((flag) => flag !== bit);
	if (!sameFlags(flags, part.flags)) push({ kind: 'change', key: part.key, flags });
}
