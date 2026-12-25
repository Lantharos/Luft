import { join } from '@luft/ui';
import { commands } from '#lib/bindings.js';
import { writeFile } from '#lib/bridge/index.js';
import { textChunks } from './chunks';
import type { Document } from './document.svelte';
import type { Workspace } from './workspace.svelte';

const DELAY_MS = 1200;
const LIMIT_CHARS = 8 * 1024 * 1024;

export class Backups {
	folder = '';
	#workspace: Workspace;
	#pending = new Map<Document, ReturnType<typeof setTimeout>>();
	#writes = new WeakMap<Document, Promise<void>>();

	constructor(workspace: Workspace) {
		this.#workspace = workspace;
	}

	schedule(document: Document) {
		clearTimeout(this.#pending.get(document));
		this.#pending.set(
			document,
			setTimeout(() => void this.#settle(document), DELAY_MS)
		);
	}

	/** Backs up what isn't yet, and gives the documents whose changes couldn't be kept. */
	async flush() {
		const pending = [...this.#pending];
		pending.forEach(([, timer]) => clearTimeout(timer));
		await Promise.all(pending.map(([document]) => this.#settle(document)));
		return this.#workspace.documents.filter((document) => document.dirty && (!document.backup || this.#pending.has(document)));
	}

	async remove(document: Document) {
		clearTimeout(this.#pending.get(document));
		this.#pending.delete(document);
		if (!document.backup) return;
		const name = document.backup;
		document.backup = null;
		await commands.backupRemove({ name }).catch(() => {});
		this.#workspace.changed();
	}

	path(name: string) {
		return join(this.folder, name);
	}

	#settle(document: Document) {
		const write = (this.#writes.get(document) ?? Promise.resolve()).then(() => this.#write(document));
		this.#writes.set(document, write);
		return write;
	}

	async #write(document: Document) {
		const timer = this.#pending.get(document);
		if (!timer) return;
		const text = this.#workspace.editor.state(document).doc;
		if (!document.dirty || text.length > LIMIT_CHARS || !this.#workspace.documents.includes(document)) return this.remove(document);
		const name = `${document.id}.txt`;
		try {
			await writeFile(textChunks(text, '\n'), { path: this.path(name), encoding: 'utf-8', bom: false });
		} catch (error) {
			return this.#workspace.report(error);
		}
		if (!this.#pending.has(document)) return void (await commands.backupRemove({ name }).catch(() => {}));
		if (this.#pending.get(document) === timer) this.#pending.delete(document);
		if (document.backup !== name) {
			document.backup = name;
			this.#workspace.changed();
		}
	}
}
