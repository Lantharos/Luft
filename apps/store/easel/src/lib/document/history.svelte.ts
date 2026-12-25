import { TILE_BYTES, type TileGrid } from '#lib/gpu/tiles.js';

const BUDGET = 1536 * TILE_BYTES;
const MOST = 300;

export interface Entry {
	label: string;
	bytes: number;
	undo(): void;
	redo(): void;
	forget?(side: 'past' | 'future'): void;
}

export class TileChange implements Entry {
	readonly bytes: number;

	constructor(
		readonly label: string,
		private readonly grid: TileGrid,
		private readonly changes: Map<number, [GPUTexture | undefined, GPUTexture | undefined]>,
		private readonly changed: (indices: number[]) => void
	) {
		this.bytes = changes.size * TILE_BYTES;
	}

	undo() {
		for (const [index, [before]] of this.changes) this.grid.set(index, before);
		this.changed([...this.changes.keys()]);
	}

	redo() {
		for (const [index, [, after]] of this.changes) this.grid.set(index, after);
		this.changed([...this.changes.keys()]);
	}

	forget(side: 'past' | 'future') {
		for (const [before, after] of this.changes.values()) (side === 'past' ? before : after)?.destroy();
	}
}

export class History {
	entries = $state<Entry[]>([]);
	position = $state(0);
	#saved = $state(0);
	#writing: number | null = null;
	#unneeded: (() => void)[] = [];
	#bytes = 0;

	constructor(private readonly most = MOST) {}

	get canUndo() {
		return this.position > 0;
	}

	get canRedo() {
		return this.position < this.entries.length;
	}

	get modified() {
		return this.#saved !== this.position;
	}

	/** Whether the current state is in a file or on its way there, so a change to it needs an entry of its own. */
	get sealed() {
		return this.position === this.#saved || this.position === this.#writing;
	}

	push(entry: Entry) {
		const dropped = this.entries.slice(this.position);
		for (const future of dropped) {
			this.#forget(future, 'future');
			this.#bytes -= future.bytes;
		}
		if (this.#saved > this.position) this.#saved = -1;
		if (this.#writing !== null && this.#writing > this.position) this.#writing = -1;
		this.entries = [...this.entries.slice(0, this.position), entry];
		this.position = this.entries.length;
		this.#bytes += entry.bytes;
		this.#trim();
	}

	undo() {
		if (!this.canUndo) return;
		this.entries[--this.position].undo();
	}

	redo() {
		if (!this.canRedo) return;
		this.entries[this.position++].redo();
	}

	jump(position: number) {
		while (this.position > position) this.undo();
		while (this.position < position) this.redo();
	}

	/** Runs `write`, which puts the current state in a file, and keeps everything that state shows until it's done. */
	async save(write: () => Promise<unknown>) {
		this.#writing = this.position;
		try {
			await write();
			this.#saved = this.#writing;
		} finally {
			this.#writing = null;
			for (const forget of this.#unneeded.splice(0)) forget();
		}
	}

	clear() {
		for (const [index, entry] of this.entries.entries()) entry.forget?.(index < this.position ? 'past' : 'future');
		this.entries = [];
		this.position = 0;
		this.#saved = 0;
		this.#bytes = 0;
	}

	#forget(entry: Entry, side: 'past' | 'future') {
		if (this.#writing === null) entry.forget?.(side);
		else this.#unneeded.push(() => entry.forget?.(side));
	}

	#trim() {
		let drop = 0;
		while (this.entries.length - drop > 1 && (this.#bytes > BUDGET || this.entries.length - drop > this.most)) {
			const oldest = this.entries[drop++];
			this.#forget(oldest, 'past');
			this.#bytes -= oldest.bytes;
		}
		if (!drop) return;
		this.entries = this.entries.slice(drop);
		this.position -= drop;
		this.#saved -= drop;
		if (this.#writing !== null) this.#writing -= drop;
	}
}
