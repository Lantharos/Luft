import type { ImageDocument } from '#lib/document/image.svelte.js';
import type { Overlay } from '#lib/editor/stage/overlay.js';
import { toHex } from '#lib/raster/color.js';
import { readRegion } from '#lib/raster/readback.js';
import type { ToolEvent, ToolHandler } from './tool';

export const LOUPE_SPAN = 11;
const HALF = (LOUPE_SPAN - 1) / 2;

export class PickerTool implements ToolHandler {
	readonly cursor = 'crosshair';
	#picking = false;

	constructor(
		private readonly doc: ImageDocument,
		private readonly pick: (color: string, secondary: boolean) => void,
		private readonly show: (overlay: Overlay | null) => void
	) {}

	down(event: ToolEvent) {
		this.#picking = true;
		void this.#sample(event);
	}

	move(event: ToolEvent) {
		if (this.#picking) void this.#sample(event);
	}

	up() {
		this.#picking = false;
		this.show(null);
	}

	cancel() {
		this.up();
	}

	async #sample(event: ToolEvent) {
		const x = Math.floor(event.x);
		const y = Math.floor(event.y);
		if (x < 0 || y < 0 || x >= this.doc.width || y >= this.doc.height) return;
		const left = Math.max(0, x - HALF);
		const top = Math.max(0, y - HALF);
		const area = { x: left, y: top, width: Math.min(this.doc.width, x + HALF + 1) - left, height: Math.min(this.doc.height, y + HALF + 1) - top };
		const read = await readRegion(this.doc.compositor.levels[0], area);
		const pixels = new Uint8ClampedArray(LOUPE_SPAN * LOUPE_SPAN * 4);
		for (let row = 0; row < area.height; row++) {
			for (let column = 0; column < area.width; column++) {
				const from = (row * area.width + column) * 4;
				const to = ((area.y + row - (y - HALF)) * LOUPE_SPAN + (area.x + column - (x - HALF))) * 4;
				const alpha = read[from + 3];
				for (let channel = 0; channel < 3; channel++) pixels[to + channel] = alpha ? (read[from + channel] * 255) / alpha : 0;
				pixels[to + 3] = alpha;
			}
		}
		const center = (HALF * LOUPE_SPAN + HALF) * 4;
		const color = pixels[center + 3] ? toHex(pixels[center], pixels[center + 1], pixels[center + 2]) : null;
		if (color) this.pick(color, event.alt);
		if (this.#picking) this.show({ kind: 'loupe', x, y, pixels, color });
	}
}
