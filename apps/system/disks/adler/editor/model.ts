import { t } from "@lantharos/kontur";
import type { Copied } from "../state/copied.ts";
import { encryptionOf } from "../state/drives.ts";
import type { Drive, PartitionTable, Volume } from "../state/types.ts";
import { inner, volumeName } from "../format.ts";

export const MiB = 1024 ** 2;
export const LOGICAL_HEADER = MiB;
const GPT_ENTRIES = 128;
const DOS_PRIMARIES = 4;
const DOS_LIMIT = 2 * 1024 ** 4;

export interface Part {
	key: string;
	pending: boolean;
	number: number | null;
	offset: number;
	size: number;
	type: string;
	name: string;
	flags: number[];
	label: string;
	filesystem: string;
	usage: string;
	used: number | null;
	mounted: boolean;
	encrypted: boolean;
	locked: boolean;
	/** Whether it’s being encrypted or decrypted. */
	converting: boolean;
	system: boolean;
	logical: boolean;
	replaced: boolean;
	/** What it’s a copy of, until that’s been made. */
	source: Copied | null;
	title: string;
}

export interface Span {
	offset: number;
	size: number;
}

export interface Layout {
	table: PartitionTable;
	start: number;
	end: number;
	extended: Span | null;
	parts: Part[];
}

export type Step =
	| { kind: 'create'; key: string; offset: number; size: number; filesystem: string; label: string; type: string; name: string; flags: number[]; source?: Copied }
	| { kind: 'delete'; key: string }
	| { kind: 'place'; key: string; offset: number; size: number }
	| { kind: 'format'; key: string; filesystem: string; label: string }
	| { kind: 'change'; key: string; type?: string; name?: string; flags?: number[]; label?: string };

export const alignDown = (value: number) => Math.floor(value / MiB) * MiB;
export const alignUp = (value: number) => Math.ceil(value / MiB) * MiB;
export const end = (span: Span) => span.offset + span.size;

function part(volume: Volume): Part {
	const contents = inner(volume);
	return {
		key: volume.block,
		pending: false,
		number: volume.number,
		offset: volume.offset,
		size: volume.size,
		type: volume.partitionType ?? '',
		name: volume.partitionName,
		flags: volume.flags,
		label: contents.label,
		filesystem: contents.fsType,
		usage: contents.usage,
		used: contents.used,
		mounted: contents.mountPoints.length > 0,
		encrypted: Boolean(volume.encryption),
		locked: Boolean(volume.encryption && !volume.encryption.cleartext),
		converting: !['on', 'off'].includes(encryptionOf(volume)?.state ?? 'on'),
		system: volume.system || Boolean(volume.encryption?.cleartext?.system),
		logical: volume.logical,
		replaced: false,
		source: null,
		title: volumeName(volume)
	};
}

export function layoutOf(drive: Drive): Layout | null {
	if (!drive.table) return null;
	const limit = drive.table === 'dos' ? Math.min(drive.size, DOS_LIMIT) : drive.size;
	return {
		table: drive.table,
		start: MiB,
		end: alignDown(limit - (drive.table === 'gpt' ? MiB : 0)),
		extended: drive.extended,
		parts: drive.segments.flatMap((segment) => (segment.kind === 'volume' && segment.number !== null ? [part(segment)] : []))
	};
}

const usageOf = (filesystem: string) => (filesystem === 'swap' ? 'other' : filesystem && 'filesystem');

const sorted = (parts: Part[]) => [...parts].sort((a, b) => a.offset - b.offset);

function updated(layout: Layout, key: string, change: (part: Part) => Part): Layout {
	return { ...layout, parts: sorted(layout.parts.map((candidate) => (candidate.key === key ? change(candidate) : candidate))) };
}

export function apply(layout: Layout, step: Step): Layout {
	switch (step.kind) {
		case 'create': {
			const source = step.source ?? null;
			const created: Part = {
				key: step.key,
				pending: true,
				number: null,
				offset: step.offset,
				size: step.size,
				type: step.type,
				name: step.name,
				flags: step.flags,
				label: step.label,
				filesystem: step.filesystem,
				usage: source?.usage ?? usageOf(step.filesystem),
				used: source ? source.used : usageOf(step.filesystem) === 'filesystem' ? 0 : null,
				mounted: false,
				encrypted: false,
				locked: false,
				converting: false,
				system: false,
				logical: inside(layout.extended, step),
				replaced: !source,
				source,
				title: step.label || step.name || source?.title || t('disks-editor-new-partition')
			};
			return { ...layout, parts: sorted([...layout.parts, created]) };
		}
		case 'delete':
			return { ...layout, parts: layout.parts.filter((candidate) => candidate.key !== step.key) };
		case 'place':
			return updated(layout, step.key, (target) => ({ ...target, offset: step.offset, size: step.size, mounted: target.mounted && target.offset === step.offset }));
		case 'format':
			return updated(layout, step.key, (target) => ({
				...target,
				filesystem: step.filesystem,
				label: step.label,
				usage: usageOf(step.filesystem),
				used: usageOf(step.filesystem) === 'filesystem' ? 0 : null,
				mounted: false,
				encrypted: false,
				locked: false,
				converting: false,
				replaced: true,
				title: step.label || target.name || target.title
			}));
		case 'change':
			return updated(layout, step.key, (target) => ({
				...target,
				type: step.type ?? target.type,
				name: step.name ?? target.name,
				flags: step.flags ?? target.flags,
				label: step.label ?? target.label,
				title: step.label || step.name || target.title
			}));
	}
}

function inside(extended: Span | null, span: Span) {
	return Boolean(extended && span.offset >= extended.offset && end(span) <= end(extended));
}

function split(gap: Span, fences: number[]): Span[] {
	const cuts = [gap.offset, ...fences.filter((point) => point > gap.offset && point < end(gap)), end(gap)];
	return cuts.slice(1).map((stop, index) => ({ offset: cuts[index], size: stop - cuts[index] }));
}

/** Free space inside an extended partition, without what it keeps in front of each one in it. */
function within(extended: Span, gap: Span): Span {
	const stop = end(gap) < end(extended) ? end(gap) - LOGICAL_HEADER : end(gap);
	return { offset: gap.offset + LOGICAL_HEADER, size: stop - gap.offset - LOGICAL_HEADER };
}

export function gaps(layout: Layout): Span[] {
	const { extended } = layout;
	const raw: Span[] = [];
	let cursor = layout.start;
	for (const candidate of layout.parts) {
		if (candidate.offset > cursor) raw.push({ offset: cursor, size: candidate.offset - cursor });
		cursor = Math.max(cursor, end(candidate));
	}
	if (layout.end > cursor) raw.push({ offset: cursor, size: layout.end - cursor });
	const fences = extended ? [extended.offset, end(extended)] : [];
	return raw
		.flatMap((gap) => split(gap, fences))
		.map((gap) => (inside(extended, gap) ? within(extended!, gap) : gap))
		.map((gap) => ({ offset: alignUp(gap.offset), size: alignDown(end(gap)) - alignUp(gap.offset) }))
		.filter((gap) => gap.size >= MiB);
}

export function creatable(layout: Layout, gap: Span) {
	if (layout.table === 'gpt') return layout.parts.length < GPT_ENTRIES ? null : t('disks-editor-table-full');
	if (inside(layout.extended, gap)) return null;
	const primaries = layout.parts.filter((candidate) => !candidate.logical).length + (layout.extended ? 1 : 0);
	return primaries < DOS_PRIMARIES ? null : t('disks-editor-mbr-full');
}
