import type { ImageDocument } from '#lib/document/image.svelte.js';
import type { CloneFrom } from '#lib/editor/settings.svelte.js';
import type { Overlay } from '#lib/editor/stage/overlay.js';
import { StrokeMask, type BrushSettings } from '#lib/gpu/brush.js';
import { blendTile } from '#lib/gpu/compositor.js';
import { blur } from '#lib/gpu/filters.js';
import { kit } from '#lib/gpu/kit.js';
import { assemble } from '#lib/raster/transform.js';
import type { ToolEvent, ToolHandler } from '../tool';
import type { StampPatch } from './patch.svelte';
import { Placement } from './placement';

export interface CloneHost {
	doc: ImageDocument;
	brush(): BrushSettings;
	from(): CloneFrom;
	aligned(): boolean;
	heal: boolean;
	label: string;
	patch: StampPatch | null;
	show(overlay: Overlay | null): void;
}

export class CloneTool implements ToolHandler {
	readonly cursor = 'crosshair';
	#source: [number, number] | null = null;
	#offset: [number, number] | null = null;
	#stroke: StrokeMask | null = null;
	#textures: GPUTexture[] = [];
	#placement: Placement | null = null;

	constructor(private readonly host: CloneHost) {}

	down(event: ToolEvent) {
		const { doc } = this.host;
		const layer = doc.active;
		const patch = this.host.patch?.texture;
		if (patch) {
			if (!layer.paintable) return;
			this.#placement = new Placement(doc, layer, patch);
			this.#placement.move(event);
			return;
		}
		if (event.alt) {
			this.#source = [event.x, event.y];
			this.#offset = null;
			this.host.show({ kind: 'point', x: event.x, y: event.y });
			return;
		}
		if (!this.#source || !layer.paintable) return;
		if (!this.host.aligned()) this.#offset = null;
		this.#offset ??= [event.x - this.#source[0], event.y - this.#source[1]];
		const brush = this.host.brush();
		const source = this.#sourceTexture();
		const low = this.host.heal ? blur(source, Math.max(4, brush.size / 2)) : null;
		this.#textures = low ? [source, low] : [source];
		this.#stroke = new StrokeMask(doc.width, doc.height, brush);
		doc.live = { layer, stroke: { grid: this.#stroke.grid, color: [0, 0, 0, 0], opacity: brush.opacity, erase: false, mask: false, clone: { source, low, offset: this.#offset, over: false } } };
		this.move(event);
	}

	#sourceTexture() {
		const { doc } = this.host;
		if (this.host.from() === 'layer') return assemble(doc.active.pixels);
		doc.scene([1, 0, 0, 1, 0, 0]);
		return assemble(doc.compositor.levels[0]);
	}

	move(event: ToolEvent) {
		if (this.#placement) return this.#placement.move(event);
		if (!this.#stroke) return;
		const bounds = this.#stroke.add(event.samples);
		if (this.#offset) this.host.show({ kind: 'point', x: event.x - this.#offset[0], y: event.y - this.#offset[1] });
		if (bounds) this.host.doc.invalidate(bounds);
	}

	up() {
		if (this.#placement) {
			this.#placement.place(this.host.label);
			this.#placement = null;
			return;
		}
		const stroke = this.#stroke;
		const { doc } = this.host;
		const live = doc.live;
		if (!stroke || !live) return;
		this.#stroke = null;
		doc.live = null;
		const selection = doc.selectionActive ? doc.selection : null;
		doc.paint(this.host.label, live.layer, [...stroke.grid.tiles.keys()], (index, target, before) =>
			blendTile(target, kit.clear, before?.createView() ?? kit.clear, kit.full, 1, 'normal', live.stroke, null, selection, index)
		);
		kit.flush();
		stroke.destroy();
		this.#releaseTextures();
	}

	cancel() {
		this.#placement?.cancel();
		this.#placement = null;
		this.#stroke?.destroy();
		this.#stroke = null;
		this.host.doc.live = null;
		this.host.show(null);
		this.#releaseTextures();
	}

	#releaseTextures() {
		for (const texture of this.#textures) texture.destroy();
		this.#textures = [];
	}
}
