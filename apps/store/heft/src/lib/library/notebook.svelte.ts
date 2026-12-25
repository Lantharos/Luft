import { recent } from '#lib/app/recent.svelte.js';
import { writeJson } from '#lib/bridge/files.js';
import { WriteQueue } from '#lib/bridge/saving.svelte.js';
import { commands } from '#lib/bindings.js';
import { newId } from '#lib/ink/stroke.js';
import { SvelteMap } from 'svelte/reactivity';
import { PageStore } from '#lib/page/storage.js';
import { reader } from '#lib/handwriting/reader.svelte.js';
import { searchIndex } from '#lib/search/index.svelte.js';
import type { NotebookEntry } from './library.svelte';
import { MM, pageSize, paperOf, type NotebookMeta, type PageEntry, type Paper } from './model';

const KEEP_LOADED = 24;
const GROW_WITHIN = 120 * MM;
const GROW_BY = 160 * MM;
const SAVE_AFTER = 400;

export class OpenNotebook {
	readonly loaded = new Map<string, PageStore>();
	readonly revisions = new SvelteMap<string, number>();
	private readonly loading = new Map<string, Promise<PageStore>>();
	private readonly queue = new WriteQueue(() => writeJson(`${this.folder}/notebook.json`, $state.snapshot(this.meta)));
	private readonly undone: string[] = [];
	private readonly done: string[] = [];
	private readonly shown = new Map<string, number>();
	private saveTimer = 0;

	constructor(readonly entry: NotebookEntry) {}

	get meta(): NotebookMeta {
		return this.entry.meta;
	}

	get folder() {
		return this.entry.folder;
	}

	store(id: string): PageStore | undefined {
		const store = this.loaded.get(id);
		if (store) {
			this.loaded.delete(id);
			this.loaded.set(id, store);
		}
		return store;
	}

	load(id: string): Promise<PageStore> {
		const loaded = this.store(id);
		if (loaded) return Promise.resolve(loaded);
		let pending = this.loading.get(id);
		if (!pending) {
			pending = PageStore.open(() => this.folder, id).then((store) => {
				this.loading.delete(id);
				store.document.onRecord = () => {
					recent.touch(this.meta.id, id);
					this.done.push(id);
					this.undone.length = 0;
				};
				store.document.listen((dirty, change) => {
					this.revisions.set(id, (this.revisions.get(id) ?? 0) + 1);
					if (change.added.length || change.objects) this.grow(id, dirty.bottom, store.document.objects);
					if (change.added.length || change.removed.length) reader.touched(this.entry, id);
					if (change.objects) void searchIndex.setTyped(this.entry, id, store.document.objects.map((object) => object.text ?? '').join('\n').trim());
				});
				this.loaded.set(id, store);
				void this.evict();
				return store;
			});
			this.loading.set(id, pending);
		}
		return pending;
	}

	private grow(id: string, bottom: number, objects: { y: number; height: number }[]) {
		const entry = this.meta.pages.find((page) => page.id === id);
		if (!entry || entry.pdf) return;
		const paper = paperOf(this.meta, entry);
		if (paper.size !== 'infinite') return;
		const lowest = Math.max(bottom, ...objects.map((object) => object.y + object.height));
		if (lowest < pageSize(paper, entry).height - GROW_WITHIN) return;
		entry.height = Math.round(lowest + GROW_BY);
		this.changed();
	}

	show(id: string) {
		this.shown.set(id, (this.shown.get(id) ?? 0) + 1);
		return () => {
			const count = (this.shown.get(id) ?? 1) - 1;
			if (count) this.shown.set(id, count);
			else this.shown.delete(id);
			void this.evict();
		};
	}

	private async evict() {
		const idle = [...this.loaded].filter(([id]) => !this.shown.has(id)).slice(0, Math.max(0, this.loaded.size - KEEP_LOADED));
		for (const [id, store] of idle) {
			if ((await store.compact()) && store.compacted && !this.shown.has(id) && this.loaded.get(id) === store) this.loaded.delete(id);
		}
	}

	undo() {
		const id = this.done.pop();
		const store = id ? this.loaded.get(id) : undefined;
		if (!id || !store?.document.canUndo) return;
		store.document.undo();
		this.undone.push(id);
	}

	redo() {
		const id = this.undone.pop();
		const store = id ? this.loaded.get(id) : undefined;
		if (!id || !store?.document.canRedo) return;
		store.document.redo();
		this.done.push(id);
	}

	indexOf(id: string) {
		return this.meta.pages.findIndex((page) => page.id === id);
	}

	addPage(at: number, paper?: Partial<Paper>): PageEntry {
		const entry: PageEntry = { id: newId(), created: Date.now(), ...(paper ? { paper } : {}) };
		this.meta.pages.splice(at, 0, entry);
		this.changed();
		return entry;
	}

	async duplicatePage(index: number): Promise<PageEntry> {
		const source = this.meta.pages[index];
		const copy: PageEntry = { ...$state.snapshot(source), id: newId(), created: Date.now() };
		await (await this.load(source.id)).writeTo(`${this.folder}/pages/${copy.id}.page`);
		this.meta.pages.splice(index + 1, 0, copy);
		this.changed();
		return copy;
	}

	trashPage(index: number) {
		const [page] = this.meta.pages.splice(index, 1);
		this.meta.trashed = [...(this.meta.trashed ?? []), { page, index, at: Date.now() }];
		this.meta.sections = this.meta.sections.filter((section) => section.page !== page.id);
		if (!this.meta.pages.length) this.addPage(0);
		this.changed();
	}

	restorePage(id: string) {
		const trashed = this.meta.trashed?.find((item) => item.page.id === id);
		if (!trashed) return;
		this.meta.trashed = this.meta.trashed!.filter((item) => item !== trashed);
		this.meta.pages.splice(Math.min(trashed.index, this.meta.pages.length), 0, trashed.page);
		this.changed();
	}

	movePage(from: number, to: number) {
		const [page] = this.meta.pages.splice(from, 1);
		this.meta.pages.splice(to > from ? to - 1 : to, 0, page);
		this.changed();
	}

	async sendPage(index: number, target: OpenNotebook, at = target.meta.pages.length) {
		const page = this.meta.pages[index];
		const store = await this.load(page.id);
		const files = store.document.objects.flatMap(({ asset }) => (asset ? [`assets/${asset}`] : []));
		if (page.pdf) files.push(`sources/${page.pdf.source}`);
		await Promise.all(files.map((file) => commands.share({ from: `${this.folder}/${file}`, to: `${target.folder}/${file}` })));
		await commands.remove({ path: `${target.folder}/pages/${page.id}.journal` });
		let written: number;
		do {
			written = store.document.revision;
			await store.writeTo(`${target.folder}/pages/${page.id}.page`);
		} while (store.document.revision !== written);
		const from = this.indexOf(page.id);
		if (from < 0) return;
		this.loaded.delete(page.id);
		store.drop();
		this.meta.pages.splice(from, 1);
		this.meta.sections = this.meta.sections.filter((section) => section.page !== page.id);
		if (!this.meta.pages.length) this.addPage(0);
		target.meta.pages.splice(at, 0, page);
		target.changed();
		this.changed();
		void searchIndex.move(page.id, this.entry, target.entry);
		if (!(await target.save()) || !(await this.save())) return;
		await Promise.all(['page', 'journal'].map((kind) => commands.remove({ path: `${this.folder}/pages/${page.id}.${kind}` })));
	}

	setPaper(paper: Paper, page: string | undefined, own: boolean) {
		const entry = this.meta.pages.find((candidate) => candidate.id === page);
		if (own && entry) entry.paper = paper;
		else {
			this.meta.paper = paper;
			if (entry) delete entry.paper;
		}
		this.changed();
	}

	addSection(page: string, title: string) {
		this.meta.sections = [...this.meta.sections.filter((section) => section.page !== page), { id: newId(), title, page }];
		this.changed();
	}

	renameSection(id: string, title: string) {
		const section = this.meta.sections.find((candidate) => candidate.id === id);
		if (section) section.title = title;
		this.changed();
	}

	removeSection(id: string) {
		this.meta.sections = this.meta.sections.filter((section) => section.id !== id);
		this.changed();
	}

	changed() {
		this.meta.modified = Date.now();
		clearTimeout(this.saveTimer);
		this.saveTimer = window.setTimeout(() => void this.save(), SAVE_AFTER);
	}

	save() {
		clearTimeout(this.saveTimer);
		this.saveTimer = 0;
		return this.queue.run();
	}

	async settle() {
		await Promise.all([this.saveTimer ? this.save() : this.queue.settled, ...[...this.loaded.values()].map((store) => store.compact())]);
	}

	drop() {
		clearTimeout(this.saveTimer);
		this.queue.drop();
		for (const store of this.loaded.values()) store.drop();
		this.loaded.clear();
	}
}
