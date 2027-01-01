import { newKey, push, select } from "./plan.ts";
import type { Part, Span } from "./model.ts";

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

export function remove(part: Part) {
	push({ kind: 'delete', key: part.key });
	select(null);
}

export function format(part: Part, filesystem: string) {
	push({ kind: 'format', key: part.key, filesystem, label: part.label });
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
