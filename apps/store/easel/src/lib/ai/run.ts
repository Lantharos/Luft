import { commands } from '#lib/bindings.js';
import type { Task } from '#lib/bindings.js';
import { finishing, inParts } from '#lib/files/jobs.js';
import { fetchBytes } from '#lib/files/pixels.js';

export async function runModel(task: Task, pixels: Uint8Array, width: number, height: number, mask: Uint8Array | null = null) {
	const id = await commands.aiBegin({ task, width, height });
	const output = await finishing(id, async () => {
		await inParts(pixels, (body) => commands.aiChunk({ id, mask: false }, { body }));
		if (mask) await inParts(mask, (body) => commands.aiChunk({ id, mask: true }, { body }));
		return commands.aiCommit({ id }, { timeoutMs: 60 * 60 * 1000 });
	});
	const data = await fetchBytes(output.file);
	await commands.releaseFiles({ paths: [output.file] });
	return { ...output, data };
}
