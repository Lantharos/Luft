import { isInside } from '@luft/ui';
import { SvelteMap } from 'svelte/reactivity';
import { commands } from '#lib/bindings.js';
import type { DirectoryChanged, FileEntry } from '#lib/bindings.js';
import { settings } from '#lib/state/settings.svelte.js';
import { pathSegments } from '#lib/utils/paths.js';
import { sortedEntries, withChanges } from '../listing/entries';
import type { FileManager } from '../manager.svelte';

export type FolderColumnModel = {
	path: string;
	current: boolean;
	trail: string | null;
};

export class ColumnsData {
	#manager: FileManager;
	#listings = new SvelteMap<string, FileEntry[]>();
	/** The last listing asked for of each folder in the strip. */
	#listed = new Map<string, number>();
	#turn = 0;
	#hidden = settings.value.showHidden;

	root: string;
	preview: string | null;
	columns: FolderColumnModel[];

	constructor(manager: FileManager) {
		this.#manager = manager;
		this.root = $derived(isInside(manager.currentPath, manager.homePath) ? manager.homePath : '/');
		this.preview = $derived.by(() => {
			if (manager.selection.size !== 1) return null;
			const [path] = manager.selection;
			return manager.entries.find((entry) => entry.path === path && entry.isDir)?.path ?? null;
		});
		this.columns = $derived.by(() => {
			const current = manager.currentPath;
			const nested = pathSegments(current).map((segment) => segment.path).filter((path) => path.length > this.root.length);
			const ancestors = [this.root, ...nested];
			const columns: FolderColumnModel[] = ancestors.map((path, index) => ({
				path,
				current: path === current,
				trail: ancestors[index + 1] ?? (path === current ? this.preview : null)
			}));
			if (this.preview) columns.push({ path: this.preview, current: false, trail: null });
			return columns;
		});
	}

	entries(path: string) {
		const listing = this.#listings.get(path);
		return listing ? sortedEntries(listing, settings.value.sortBy, settings.value.sortAsc) : [];
	}

	/** Lists the folders that are new in the strip once changes in them are followed, and lets go of those that left. */
	follow = async (columns: FolderColumnModel[]) => {
		if (this.#hidden !== settings.value.showHidden) this.#forget();
		const shown = new Set(columns.map((column) => column.path));
		for (const path of this.#listed.keys()) if (!shown.has(path)) this.#drop(path);
		const beside = columns.filter((column) => !column.current).map((column) => column.path);
		await this.#manager.watchBeside(beside);
		for (const path of beside) if (!this.#listed.has(path)) void this.#fetch(path);
	};

	/** Keeps the current folder's entries for when it stands beside another. */
	keep = (path: string, entries: FileEntry[]) => {
		this.#listed.set(path, ++this.#turn);
		this.#listings.set(path, entries);
	};

	receive = ({ path, changes }: DirectoryChanged) => {
		if (path === this.#manager.currentPath || !this.#listed.has(path)) return;
		const listing = this.#listings.get(path);
		if (changes && listing) this.#listings.set(path, withChanges(listing, changes));
		else void this.#fetch(path);
	};

	#drop(path: string) {
		this.#listed.delete(path);
		this.#listings.delete(path);
	}

	#forget() {
		this.#hidden = settings.value.showHidden;
		this.#listed.clear();
		this.#listings.clear();
	}

	async #fetch(path: string) {
		const turn = ++this.#turn;
		this.#listed.set(path, turn);
		const listing = await commands.listDirectory({ path, showHidden: settings.value.showHidden }).catch(() => null);
		if (this.#listed.get(path) === turn) this.#listings.set(path, listing?.entries ?? []);
	}
}
