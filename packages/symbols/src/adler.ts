import { resolve } from 'node:path';
import { components, drawings, icon } from './build.js';

export async function symbols(out: string) {
	const paths = new Map<string, string>();
	const controls = resolve(import.meta.dir, '../drawings/controls');
	for (const path of new Bun.Glob('*/*.svg').scanSync({ cwd: controls })) {
		paths.set(path.split('/')[1].slice(0, -4), resolve(controls, path));
	}
	for (const [name, drawing] of await drawings()) {
		if (drawing.context !== 'app' || paths.has(name)) continue;
		const path = resolve(out, 'mochi', name + '.svg');
		await Bun.write(path, icon(drawing.shapes, false));
		paths.set(name, path);
	}
	const names = await components();
	for (const [name, target] of names) names.set(name, target.replace(/-symbolic$/, ''));
	names.set('list', 'view-list');
	names.set('download', 'download');
	return { paths: Object.fromEntries(paths), names: Object.fromEntries(names) };
}
