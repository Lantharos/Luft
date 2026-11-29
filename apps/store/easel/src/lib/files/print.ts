import { print } from '@lantharos/sabine';
import type { ImageDocument } from '#lib/document/image.svelte.js';
import { readRegion } from '#lib/raster/readback.js';
import { straightImage } from './clipboard';

export async function printImage(doc: ImageDocument) {
	doc.scene([1, 0, 0, 1, 0, 0]);
	const pixels = await readRegion(doc.compositor.levels[0], doc.bounds);
	const canvas = document.createElement('canvas');
	canvas.width = doc.width;
	canvas.height = doc.height;
	canvas.getContext('2d')!.putImageData(straightImage(pixels, doc.width, doc.height), 0, 0);
	canvas.style.display = 'none';
	document.body.append(canvas);
	try {
		await print.element(canvas);
	} finally {
		canvas.remove();
	}
}
