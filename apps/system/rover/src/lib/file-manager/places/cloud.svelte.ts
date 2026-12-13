import { SvelteMap } from 'svelte/reactivity';
import { basename, isInside, join, parent } from '@luft/ui';
import { commands } from '#lib/bindings.js';
import type { CloudConflict, Document, Drive, FileEntry, FileState } from '#lib/bindings.js';
import { googleMime } from '#lib/utils/kinds.js';

function documentEntry(path: string, document: Document): FileEntry {
	return {
		name: document.name,
		path,
		isDir: false,
		isFile: true,
		isHidden: false,
		size: 0,
		modified: document.modified || null,
		mimeType: googleMime(document.kind),
		extension: null,
		writable: true,
		locked: null
	};
}

export class CloudState {
	available = $state(false);
	drives = $state.raw<Drive[]>([]);
	states = $state.raw<Record<string, FileState>>({});
	folder = $state('');
	#documents = new SvelteMap<string, Document>();

	documentEntries = $derived([...this.#documents].map(([path, document]) => documentEntry(path, document)));

	load = async () => {
		try {
			this.drives = await commands.cloudDrives();
			this.available = true;
		} catch {
			this.available = false;
			this.drives = [];
		}
		await this.#refresh();
	};

	follow = (folder: string) => {
		if (folder !== this.folder) {
			this.states = {};
			this.#documents.clear();
		}
		this.folder = folder;
		void this.#refresh();
	};

	holding(path: string) {
		return this.drives.find((drive) => isInside(path, drive.path));
	}

	stateOf(path: string): FileState | undefined {
		return parent(path) === this.folder ? this.states[basename(path)] : undefined;
	}

	documentAt = (path: string) => this.#documents.get(path);

	forgetDocuments(paths: string[]) {
		for (const path of paths) this.#documents.delete(path);
	}

	conflictsIn(folder: string): { drive: Drive; conflict: CloudConflict }[] {
		const drive = this.holding(folder);
		if (!drive) return [];
		return drive.conflicts
			.filter((conflict) => parent(`${drive.path}/${conflict.copy}`) === folder)
			.map((conflict) => ({ drive, conflict }));
	}

	onlineOnly = (path: string) => Boolean(this.holding(path)) && this.stateOf(path) !== 'local';

	unreachable(path: string) {
		const drive = this.holding(path);
		return Boolean(drive && drive.state !== 'ready' && this.stateOf(path) === 'online');
	}

	async #refresh() {
		const folder = this.folder;
		const drive = folder ? this.holding(folder) : undefined;
		if (!drive) return;
		const [states, documents] = await Promise.all([
			commands.cloudStates({ path: folder }).catch(() => null),
			drive.provider === 'google' ? commands.cloudDocuments({ path: folder }).catch(() => null) : null
		]);
		if (folder !== this.folder) return;
		if (states) this.states = states;
		if (documents) this.#showDocuments(folder, documents);
	}

	#showDocuments(folder: string, documents: Document[]) {
		const present = new Map(documents.map((document) => [join(folder, document.name), document]));
		for (const path of this.#documents.keys()) if (!present.has(path)) this.#documents.delete(path);
		for (const [path, document] of present) {
			const shown = this.#documents.get(path);
			if (!shown || shown.modified !== document.modified || shown.link !== document.link) this.#documents.set(path, document);
		}
	}
}
