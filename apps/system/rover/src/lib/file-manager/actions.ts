import { appWindow } from '@lantharos/sabine';
import { isInside, parent } from '@luft/ui';
import { commands } from '#lib/bindings.js';
import { LONG_WORK } from '#lib/bridge/index.js';
import { dialogs } from '#lib/features/dialogs.svelte.js';
import * as documents from '#lib/features/documents.js';
import { offeredFiles, offerFiles } from './clipboard';
import type { FileManager } from './manager.svelte';

export class FileActions {
	#manager: FileManager;

	constructor(manager: FileManager) {
		this.#manager = manager;
	}

	closeWindow = () => {
		const working = this.#manager.operations.some((operation) => operation.completedAt === null);
		if (working) dialogs.stillWorking();
		else void appWindow.close();
	};

	extractNextTo = async (path: string) => {
		const manager = this.#manager;
		await commands.extractArchives({ paths: [path], destination: parent(path) }).then(manager.offerAppWhenDone, manager.notify);
	};

	copy = () => this.#offer('copy');

	cut = () => this.#offer('cut');

	paste = async () => {
		const manager = this.#manager;
		const carried = await offeredFiles();
		if (!carried || manager.view !== 'home') return;
		const moving = await this.transfer(carried.paths, manager.currentPath, carried.move);
		if (!carried.move || !moving) return;
		manager.clipboard = { items: [], operation: null };
		manager.offerMovedWhenDone(moving, carried.paths);
	};

	/** Offers what a cut and paste moved at its new place, unless something else was copied meanwhile. */
	offerMoved = async (cut: string[], arrived: string[]) => {
		const carried = await offeredFiles();
		if (!carried?.move || carried.paths.join('\n') !== cut.join('\n')) return;
		await offerFiles(arrived, false).catch(this.#manager.notify);
	};

	watchClipboard = async () => {
		const manager = this.#manager;
		const carried = await offeredFiles();
		manager.canPaste = carried !== null;
		const cutting = manager.clipboard.items.map((item) => item.path);
		const stillCutting = carried?.move && carried.paths.length === cutting.length && carried.paths.every((path) => cutting.includes(path));
		if (manager.clipboard.operation === 'cut' && !stillCutting) manager.clipboard = { items: [], operation: null };
	};

	transfer = async (sources: string[], destination: string, move: boolean) => {
		const manager = this.#manager;
		if (sources.length === 0 || sources.some((source) => isInside(destination, source))) return;
		if (move && sources.every((source) => parent(source) === destination)) return;
		try {
			if (!move) return await commands.copyItems({ sources, destination });
			const moving = await commands.moveItems({ sources, destination });
			if (destination !== manager.currentPath) this.#hideEntries(sources);
			return moving;
		} catch (caught) {
			manager.notify(caught);
		}
	};

	trashSelected = async () => {
		const manager = this.#manager;
		const selected = [...manager.selection];
		if (selected.length === 0) return;
		if (manager.view === 'trash') return dialogs.deleteForever(selected);
		await this.trash(selected);
	};

	deleteForever = async (ids: string[]) => {
		await commands.deletePermanently({ ids }, LONG_WORK).catch(this.#manager.notify);
	};

	deleteItems = async (paths: string[]) => {
		const manager = this.#manager;
		const previous = manager.entries;
		this.#hideEntries(paths);
		await commands.deleteItems({ paths }, LONG_WORK).catch((caught) => {
			manager.entries = previous;
			manager.notify(caught);
		});
	};

	trash = async (chosen: string[]) => {
		const manager = this.#manager;
		const googleDocuments = chosen.filter(manager.cloud.documentAt);
		if (googleDocuments.length > 0) void documents.trash(manager, googleDocuments);
		const all = chosen.filter((path) => !manager.cloud.documentAt(path));
		const withoutTrash = all.filter((path) => manager.cloud.holding(path));
		if (withoutTrash.length > 0) dialogs.deleteItems(withoutTrash);
		const paths = all.filter((path) => !withoutTrash.includes(path));
		if (paths.length === 0) return;
		const previous = manager.entries;
		this.#hideEntries(paths);
		try {
			await commands.moveToTrash({ paths }, LONG_WORK);
		} catch (caught) {
			manager.entries = previous;
			manager.notify(caught);
		}
	};

	restoreTrash = async (ids: string[]) => {
		if (ids.length === 0) return;
		await commands.restoreFromTrash({ ids }, LONG_WORK).catch(this.#manager.notify);
	};

	emptyTrash = async (trashPath: string | null) => {
		await commands.emptyTrash({ trashPath }, LONG_WORK).catch(this.#manager.notify);
	};

	#offer(operation: 'copy' | 'cut') {
		const manager = this.#manager;
		const items = manager.selectedEntries;
		if (items.length === 0) return;
		manager.clipboard = { items, operation };
		manager.canPaste = true;
		offerFiles(items.map((item) => item.path), operation === 'cut').catch(manager.notify);
	}

	#hideEntries(paths: string[]) {
		const manager = this.#manager;
		const hidden = new Set(paths);
		manager.entries = manager.entries.filter((entry) => !hidden.has(entry.path));
		for (const path of paths) manager.selection.delete(path);
	}
}
