import type { ImageDocument } from '#lib/document/image.svelte.js';
import type { CloneFrom } from '#lib/editor/settings.svelte.js';
import { device } from '#lib/gpu/device.js';
import { clipboardImage, pngOf } from '#lib/files/clipboard.js';
import { readRegion } from '#lib/raster/readback.js';

const USAGE = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT;

export class StampPatch {
	texture = $state.raw<GPUTexture | null>(null);
	preview = $state<string | null>(null);

	async fromSelection(doc: ImageDocument, from: CloneFrom, label: string) {
		const area = doc.selectionBounds;
		if (!doc.selectionActive || !area) return;
		const x = Math.max(0, Math.floor(area.x));
		const y = Math.max(0, Math.floor(area.y));
		const bounds = { x, y, width: Math.min(doc.width, Math.ceil(area.x + area.width)) - x, height: Math.min(doc.height, Math.ceil(area.y + area.height)) - y };
		if (bounds.width <= 0 || bounds.height <= 0) return;
		doc.scene([1, 0, 0, 1, 0, 0]);
		const [pixels, mask] = await Promise.all([readRegion(from === 'all' ? doc.compositor.levels[0] : doc.active.pixels, bounds), readRegion(doc.selection, bounds)]);
		for (let at = 0; at < mask.length; at++) {
			const amount = mask[at] / 255;
			for (let channel = 0; channel < 4; channel++) pixels[at * 4 + channel] *= amount;
		}
		const texture = device.createTexture({ size: [bounds.width, bounds.height], format: 'rgba8unorm', usage: USAGE });
		device.queue.writeTexture({ texture }, pixels, { bytesPerRow: bounds.width * 4 }, [bounds.width, bounds.height]);
		this.#use(texture, await pngOf(pixels, bounds.width, bounds.height));
		doc.clearSelection(label);
	}

	async fromClipboard() {
		const bitmap = await clipboardImage();
		if (!bitmap) return false;
		const texture = device.createTexture({ size: [bitmap.width, bitmap.height], format: 'rgba8unorm', usage: USAGE });
		device.queue.copyExternalImageToTexture({ source: bitmap }, { texture, premultipliedAlpha: true }, [bitmap.width, bitmap.height]);
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
		bitmap.close();
		this.#use(texture, await canvas.convertToBlob({ type: 'image/png' }));
		return true;
	}

	#use(texture: GPUTexture, preview: Blob) {
		this.clear();
		this.texture = texture;
		this.preview = URL.createObjectURL(preview);
	}

	clear() {
		this.texture?.destroy();
		if (this.preview) URL.revokeObjectURL(this.preview);
		this.texture = null;
		this.preview = null;
	}
}
