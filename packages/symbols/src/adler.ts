import { resolve } from 'node:path';
import { components, drawings, icon } from './build.js';

export async function symbols() {
	const sources = new Map<string, string>();
	const controls = resolve(import.meta.dir, '../drawings/controls');
	for (const path of new Bun.Glob('*/*.svg').scanSync({ cwd: controls })) {
		const svg = await Bun.file(resolve(controls, path)).text();
		sources.set(path.split('/')[1].slice(0, -4), svg.trim());
	}
	for (const [name, drawing] of await drawings()) {
		if ((drawing.context !== 'app' && drawing.context !== 'mimetypes') || sources.has(name)) continue;
		sources.set(name, icon(drawing.shapes, false).trimEnd());
	}
	const names = await components();
	for (const [name, target] of names) names.set(name, target.replace(/-symbolic$/, ''));
	names.set('list', 'view-list');
	names.set('download', 'download');
	return { sources: Object.fromEntries(sources), names: Object.fromEntries(names) };
}
