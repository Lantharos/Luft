import type { FileEntry, Ways } from '#lib/bindings.js';
import type { UnlockRequest } from './encryption.svelte';


export type OpenDialog =
	| { kind: 'open-in'; path: string }
	| { kind: 'properties'; entries: FileEntry[] }
	| { kind: 'rename'; entries: FileEntry[] }
	| { kind: 'compress'; entries: FileEntry[]; destination: string }
	| { kind: 'look'; entries: FileEntry[] }
	| { kind: 'empty-trash'; trashPath: string | null }
	| { kind: 'delete-forever'; ids: string[] }
	| { kind: 'delete-items'; paths: string[] }
	| { kind: 'encrypt'; entries: FileEntry[] }
	| { kind: 'unlock'; request: UnlockRequest }
	| { kind: 'recovery-key'; key: string; opens: string[] }
	| { kind: 'change-lock'; entry: FileEntry; ways: Ways }
	| { kind: 'share-encrypted'; entry: FileEntry; ways: Ways | null }
	| { kind: 'my-key' }
	| { kind: 'still-working' }
	| { kind: 'connect' };

class Dialogs {
	current = $state.raw<OpenDialog | null>(null);

	openIn = (path: string) => {
		this.current = { kind: 'open-in', path };
	};

	properties = (entries: FileEntry[]) => this.#open({ kind: 'properties', entries });

	rename = (entries: FileEntry[]) => this.#open({ kind: 'rename', entries });

	compress = (entries: FileEntry[], destination: string) => this.#open({ kind: 'compress', entries, destination });

	look = (entries: FileEntry[]) => this.#open({ kind: 'look', entries });

	emptyTrash = (trashPath: string | null) => {
		this.current = { kind: 'empty-trash', trashPath };
	};

	deleteForever = (ids: string[]) => {
		this.current = { kind: 'delete-forever', ids };
	};

	deleteItems = (paths: string[]) => {
		this.current = { kind: 'delete-items', paths };
	};

	encrypt = (entries: FileEntry[]) => this.#open({ kind: 'encrypt', entries });

	unlock = (request: UnlockRequest) => {
		this.current = { kind: 'unlock', request };
	};

	recoveryKey = (key: string, opens: string[]) => {
		this.current = { kind: 'recovery-key', key, opens };
	};

	changeLock = (entry: FileEntry, ways: Ways) => {
		this.current = { kind: 'change-lock', entry, ways };
	};

	shareEncrypted = (entry: FileEntry, ways: Ways | null) => {
		this.current = { kind: 'share-encrypted', entry, ways };
	};

	myKey = () => {
		this.current = { kind: 'my-key' };
	};

	stillWorking = () => {
		this.current = { kind: 'still-working' };
	};

	connect = () => {
		this.current = { kind: 'connect' };
	};

	close = () => {
		this.current = null;
	};

	#open(dialog: Extract<OpenDialog, { entries: FileEntry[] }>) {
		if (dialog.entries.length > 0) this.current = dialog;
	}
}

export const dialogs = new Dialogs();
