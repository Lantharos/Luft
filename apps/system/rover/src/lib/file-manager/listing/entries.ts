import type { FileEntry, SortBy, TrashItem } from '#lib/bindings.js';

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

const comparators: Record<SortBy, (a: FileEntry, b: FileEntry) => number> = {
	name: (a, b) => collator.compare(a.name, b.name),
	size: (a, b) => a.size - b.size,
	date: (a, b) => (a.modified ?? 0) - (b.modified ?? 0),
	type: (a, b) => collator.compare(a.extension ?? '', b.extension ?? '') || collator.compare(a.name, b.name)
};

export function isTrashed(entry: FileEntry): entry is TrashItem {
	return 'deletedAt' in entry;
}

/** When an entry changed, or was deleted once it's in the trash. */
export function dateOf(entry: FileEntry) {
	return isTrashed(entry) ? entry.deletedAt : entry.modified;
}

export function sortedEntries(items: FileEntry[], sortBy: SortBy, sortAsc: boolean) {
	const compare = comparators[sortBy];
	const direction = sortAsc ? 1 : -1;
	return items.toSorted((a, b) => {
		if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
		return compare(a, b) * direction || collator.compare(a.path, b.path);
	});
}

export function visibleEntries(items: FileEntry[], query: string, shows: ((entry: FileEntry) => boolean) | null) {
	const normalized = query.trim().toLowerCase();
	if (!normalized && !shows) return items;
	return items.filter((entry) => entry.name.toLowerCase().includes(normalized) && (!shows || shows(entry)));
}
