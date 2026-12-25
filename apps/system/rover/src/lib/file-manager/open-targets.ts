import { parent } from '@luft/ui';
import type { SingleInstanceEvent } from '@lantharos/sabine';
import { commands } from '#lib/bindings.js';
import type { Launch } from '#lib/bindings.js';
import { isArchive } from '#lib/features/archives.js';
import { dialogs } from '#lib/features/dialogs.svelte.js';
import { looksRemote } from './location/addresses';
import type { FileManager } from './manager.svelte';

const TRASH = 'trash:///';

export async function openLaunch(manager: FileManager, { paths, reveal, properties }: Launch) {
	for (const [index, path] of paths.entries()) {
		if (path === TRASH) await (index === 0 ? manager.showView('trash') : manager.openViewInTab('trash'));
		else await open(manager, path, reveal, index === 0 ? manager.navigate : manager.openTab);
	}
	if (properties) await showProperties(manager, paths);
}

export async function openActivation(manager: FileManager, activation: SingleInstanceEvent) {
	const { paths, reveal, properties } = await commands.resolveArguments(activation);
	for (const path of paths) {
		if (path === TRASH) await manager.openViewInTab('trash');
		else await open(manager, path, reveal, manager.openTab);
	}
	if (properties) await showProperties(manager, paths);
}

async function showProperties(manager: FileManager, paths: string[]) {
	await Promise.all(paths.map((path) => commands.getFileInfo({ path }))).then(dialogs.properties, manager.notify);
}

async function open(manager: FileManager, path: string, reveal: boolean, show: (folder: string) => Promise<void>) {
	if (looksRemote(path)) return manager.openAddress(path, show);
	const entry = await commands.getFileInfo({ path }).catch(() => null);
	if (!entry || entry.isDir) return show(path);
	await show(parent(entry.path));
	manager.selectOnly(entry.path);
	if (!reveal && isArchive(entry.name)) await manager.actions.extractNextTo(entry.path);
}
