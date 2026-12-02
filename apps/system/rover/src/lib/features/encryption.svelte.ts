import { t } from '@luft/i18n';
import { activationToken, parent } from '@luft/ui';
import { commands } from '#lib/bindings.js';
import type { FileEntry, Unlocking, Ways } from '#lib/bindings.js';
import type { FileManager } from '#lib/file-manager/manager.svelte.js';
import { dialogs } from './dialogs.svelte';

export const LONG_WORK = { timeoutMs: 24 * 60 * 60 * 1000 };
export const KEY_WAIT = { timeoutMs: 120_000 };

export interface UnlockRequest {
	entry: FileEntry;
	ways: Ways;
	title: string;
	action: string;
	run: (unlocking: Unlocking) => Promise<void>;
}

const paths = (entries: FileEntry[]) => entries.map((entry) => entry.path);

export const isLuft = (ways: Ways) => ways.password || ways.recovery || ways.keys.length > 0;

async function unlocked(manager: FileManager, entry: FileEntry, title: string, action: string, run: UnlockRequest['run']) {
	const ways = await commands.encryptionWays({ path: entry.path }).catch(manager.notify);
	if (!ways) return;
	if (ways.sharedKey && !isLuft(ways)) {
		const opened = await run({ kind: 'mine' }).then(
			() => true,
			() => false
		);
		if (opened || !ways.sharedPassword) {
			if (!opened) manager.notify(t('rover-encrypted-not-yours'));
			return;
		}
	}
	dialogs.unlock({ entry, ways, title, action, run });
}

export function encrypt(entries: FileEntry[]) {
	if (entries.length > 0) dialogs.encrypt(entries);
}

export function open(manager: FileManager, entry: FileEntry) {
	if (entry.locked === 'openVault') return manager.navigate(entry.path);
	const vault = entry.locked === 'vault';
	return unlocked(manager, entry, vault ? t('rover-unlock-vault-title', { name: entry.name }) : t('rover-unlock-title', { name: entry.name }), vault ? t('rover-unlock') : t('rover-open'), async (unlocking) => {
		const opened = await commands.encryptionOpen({ path: entry.path, unlocking, token: await activationToken() }, KEY_WAIT);
		if (opened.kind === 'folder') await manager.navigate(opened.path);
	});
}

export function decrypt(manager: FileManager, entries: FileEntry[]) {
	const [first] = entries;
	if (!first) return;
	return unlocked(manager, first, t('rover-decrypt-title', { count: entries.length, name: first.name }), t('rover-decrypt'), async (unlocking) => {
		await commands.decryptItems({ paths: paths(entries), unlocking }, LONG_WORK);
		await manager.refreshListing(manager.currentPath);
	});
}

export async function change(manager: FileManager, entry: FileEntry) {
	const ways = await commands.encryptionWays({ path: entry.path }).catch(manager.notify);
	if (ways) dialogs.changeLock(entry, ways);
}

export async function share(manager: FileManager, entry: FileEntry) {
	if (entry.locked !== 'file') return dialogs.shareEncrypted(entry, null);
	const ways = await commands.encryptionWays({ path: entry.path }).catch(manager.notify);
	if (ways) dialogs.shareEncrypted(entry, ways);
}

export async function lock(manager: FileManager, entry: FileEntry) {
	const leaving = manager.currentPath === entry.path || manager.currentPath.startsWith(`${entry.path}/`);
	if (leaving) await manager.navigate(parent(entry.path));
	await commands.encryptionLock({ path: entry.path }).catch(manager.notify);
	await manager.refreshListing(manager.currentPath);
}
