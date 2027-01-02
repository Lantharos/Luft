import { createMemo } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import { current } from "../map/pieces.ts";
import { support } from "../state/drives.ts";
import { isLuftStorage } from "../state/partitionTypes.ts";
import { layout } from "./plan.ts";
import { alignUp, end, LOGICAL_HEADER, MiB, type Layout, type Part } from "./model.ts";

const OFFLINE_SHRINK = 2;
const OFFLINE_GROW = 4;
const ONLINE_SHRINK = 8;
const ONLINE_GROW = 16;
const SHRINKS = ONLINE_SHRINK | OFFLINE_SHRINK;
const GROWS = ONLINE_GROW | OFFLINE_GROW;
const HEADROOM: Record<string, [number, number]> = { btrfs: [1.25, 256 * MiB] };
const DEFAULT_HEADROOM: [number, number] = [1.1, 64 * MiB];
const ENCRYPTION = 32 * MiB;
const SMALLEST: Record<string, number> = { btrfs: 128 * MiB, ext4: 16 * MiB, vfat: 34 * MiB, xfs: 300 * MiB, f2fs: 52 * MiB };

export interface Limits {
	before: number;
	after: number;
	smallest: number;
	largest: number;
	movable: boolean;
	notes: string[];
}

function smallestFor(filesystem: string) {
	return SMALLEST[filesystem] ?? MiB;
}

export function neighbours(layout: Layout, part: Part) {
	const index = layout.parts.findIndex((candidate) => candidate.key === part.key);
	const previous = layout.parts[index - 1];
	const next = layout.parts[index + 1];
	let before = previous ? alignUp(end(previous)) : layout.start;
	let after = next ? next.offset : layout.end;
	const extended = layout.extended;
	if (extended && !part.logical) {
		if (part.offset < extended.offset) after = Math.min(after, extended.offset);
		else before = Math.max(before, alignUp(end(extended)));
	}
	if (extended && part.logical) {
		before = Math.max(before, extended.offset) + LOGICAL_HEADER;
		after = Math.min(next?.logical ? after - LOGICAL_HEADER : after, end(extended));
	}
	return { before: Math.min(before, part.offset), after: Math.max(after, end(part)) };
}

function resizing(part: Part) {
	if (part.source) return { grow: ((support(part.filesystem)?.resize ?? 0) & GROWS) !== 0, shrink: true, smallest: alignUp(part.source.size) };
	if (part.pending || (part.replaced && !part.filesystem)) return { grow: true, shrink: true, smallest: smallestFor(part.filesystem) };
	if (!part.usage) return { grow: true, shrink: true, smallest: MiB };
	if (part.usage !== 'filesystem' || isLuftStorage(part.type)) return { grow: false, shrink: false, smallest: part.size };
	const flags = support(part.filesystem)?.resize ?? 0;
	const known = part.used !== null;
	const [share, margin] = HEADROOM[part.filesystem] ?? DEFAULT_HEADROOM;
	const kept = part.encrypted ? ENCRYPTION : 0;
	const smallest = known ? kept + Math.max(smallestFor(part.filesystem), alignUp((part.used ?? 0) * share + margin)) : part.size;
	return { grow: (flags & GROWS) !== 0, shrink: known && (flags & SHRINKS) !== 0, smallest: Math.min(part.size, smallest) };
}

/** Moving one inside an extended partition gives those after it other numbers. */
const pinned = (layout: Layout, part: Part) =>
	part.logical && layout.parts.some(({ logical, system, number }) => logical && system && (number ?? 0) > (part.number ?? Infinity));

export function limitsOf(layout: Layout, part: Part): Limits {
	const { before, after } = neighbours(layout, part);
	const notes: string[] = [];
	const fixed = part.system || part.converting;
	const size = fixed ? { grow: false, shrink: false, smallest: part.size } : resizing(part);
	const held = !part.system && pinned(layout, part);
	const movable = !fixed && !held;
	if (part.system) notes.push(t('disks-editor-note-system-fixed'));
	else if (held) notes.push(t('disks-editor-note-before-system'));
	if (part.converting) notes.push(t('disks-editor-note-converting'));
	else if (part.locked) notes.push(t('disks-editor-note-locked'));
	else if (!part.pending && !part.replaced && part.usage === 'filesystem' && part.used === null && !part.system)
		notes.push(t('disks-editor-note-mount'));
	else if (part.usage && part.usage !== 'filesystem' && !part.encrypted) notes.push(t('disks-editor-note-unknown-contents'));
	if (!part.system && part.mounted) notes.push(t('disks-editor-note-unmounts'));
	const start = movable ? before : part.offset;
	const stop = movable || size.grow ? after : end(part);
	return {
		before: start,
		after: stop,
		smallest: size.shrink ? size.smallest : part.size,
		largest: size.grow ? stop - start : part.size,
		movable,
		notes
	};
}

/** How far the partition that’s picked can go. */
export const limits = createMemo(() => {
  const part = current()?.part;
  return part ? limitsOf(layout()!, part) : null;
});
