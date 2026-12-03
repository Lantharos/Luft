import type { ImageDocument } from '#lib/document/image.svelte.js';
import type { Layer } from '#lib/document/layers.svelte.js';
import { blendTile } from '#lib/gpu/compositor.js';
import { kit } from '#lib/gpu/kit.js';
import { newTile, TileGrid, type Rect } from '#lib/gpu/tiles.js';
import type { ToolEvent } from '../tool';

export class Placement {
	#grid: TileGrid | null = null;
	#rect: Rect | null = null;

	constructor(
		private readonly doc: ImageDocument,
		private readonly layer: Layer,
		private readonly patch: GPUTexture
	) {}

	move(event: ToolEvent) {
		const { doc, patch } = this;
		const rect = { x: Math.round(event.x - patch.width / 2), y: Math.round(event.y - patch.height / 2), width: patch.width, height: patch.height };
		const previous = this.#rect;
		this.#grid?.destroy();
		const grid = new TileGrid(doc.width, doc.height, 'r8unorm');
		for (const index of grid.indicesIn(rect)) {
			const tile = newTile('r8unorm');
			kit.pass(tile.createView(), [1, 0, 0, 1]).end();
			grid.set(index, tile);
		}
		kit.flush();
		this.#grid = grid;
		this.#rect = rect;
		doc.live = { layer: this.layer, stroke: { grid, color: [0, 0, 0, 0], opacity: 1, erase: false, mask: false, clone: { source: patch, low: null, offset: [rect.x, rect.y], over: true } } };
		if (previous) doc.invalidate(previous);
		doc.invalidate(rect);
	}

	place(label: string) {
		const { doc } = this;
		const live = doc.live;
		const grid = this.#grid;
		doc.live = null;
		if (!live || !grid) return;
		const selection = doc.selectionActive ? doc.selection : null;
		doc.paint(label, live.layer, [...grid.tiles.keys()], (index, target, before) =>
			blendTile(target, kit.clear, before?.createView() ?? kit.clear, kit.full, 1, 'normal', live.stroke, null, selection, index)
		);
		kit.flush();
		this.#release();
	}

	cancel() {
		const rect = this.#rect;
		this.doc.live = null;
		this.#release();
		if (rect) this.doc.invalidate(rect);
	}

	#release() {
		this.#grid?.destroy();
		this.#grid = null;
		this.#rect = null;
	}
}
