import { commands } from '#lib/bindings.js';

const PART = 24 << 20;

export async function finishing<T>(id: number, work: () => Promise<T>) {
	try {
		return await work();
	} catch (error) {
		await commands.jobDiscard({ id });
		throw error;
	}
}

export async function inParts(data: Uint8Array, send: (part: Uint8Array) => Promise<unknown>) {
	for (let at = 0; at < data.length; at += PART) await send(data.subarray(at, at + PART));
}

export async function upload(data: Uint8Array) {
	let id: number | null = null;
	try {
		await inParts(data, async (part) => (id = await commands.upload({ id }, { body: part })));
	} catch (error) {
		if (id !== null) await commands.jobDiscard({ id });
		throw error;
	}
	return id!;
}
