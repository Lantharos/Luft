import { t } from '@luft/i18n';
import { basename } from '@luft/ui';
import { commands } from '#lib/bindings.js';
import type { ExportFormat } from '#lib/bindings.js';
import * as api from '#lib/bridge/index.js';
import type { FileManager } from '#lib/file-manager/manager.svelte.js';
import { history } from './history.svelte';

export async function open(manager: FileManager, path: string) {
	const document = manager.cloud.documentAt(path);
	if (document) await api.openLink(document.link).catch(manager.notify);
}

export async function saveAs(manager: FileManager, path: string, format: ExportFormat) {
	const folder = manager.userDirs?.downloads ?? manager.homePath;
	history.working(t('rover-document-saving', { name: basename(path) }));
	try {
		const saved = await commands.cloudExportDocument({ path, format, folder }, { timeoutMs: 600_000 });
		history.inform(t('rover-document-saved', { name: basename(saved) }));
	} catch (caught) {
		history.dismiss();
		manager.notify(caught);
	}
}

export async function copyLink(manager: FileManager, path: string) {
	const document = manager.cloud.documentAt(path);
	if (!document) return;
	try {
		await navigator.clipboard.writeText(document.link);
		history.inform(t('rover-document-link-copied'));
	} catch (caught) {
		manager.notify(caught);
	}
}

export async function rename(path: string, name: string) {
	await commands.cloudRenameDocument({ path, name }, { timeoutMs: 60_000 });
}

export async function trash(manager: FileManager, paths: string[]) {
	manager.cloud.forgetDocuments(paths);
	for (const path of paths) manager.selection.delete(path);
	const trashed = await Promise.allSettled(paths.map((path) => commands.cloudTrashDocument({ path }, { timeoutMs: 60_000 })));
	const refused = trashed.find((outcome) => outcome.status === 'rejected');
	if (refused) {
		manager.notify(refused.reason);
		await manager.refreshListing(manager.currentPath);
	} else {
		history.inform(paths.length === 1 ? t('rover-document-trashed-one', { name: basename(paths[0]) }) : t('rover-document-trashed', { count: paths.length }));
	}
}
