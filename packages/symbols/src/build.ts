import { existsSync, readdirSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';

import { aliases, components, drawings, icon, type Drawing } from '../../../../kontur/icons/tools/drawings.ts';
import { layers } from '../../../../kontur/icons/tools/outline.ts';
import { padded } from '../../../../kontur/icons/tools/padded.ts';
import { MIRRORED } from './mirrored.js';

const ROOT = join(import.meta.dir, '..');
const OUTPUTS = ['theme', 'icons'];
const SHELL = ['kestrel/actions', 'kestrel/status'];
const checking = process.argv.includes('--check');

const CONTEXTS: Record<string, string> = {
	actions: 'Actions',
	categories: 'Categories',
	devices: 'Devices',
	emotes: 'Emotes',
	legacy: 'Legacy',
	mimetypes: 'MimeTypes',
	places: 'Places',
	status: 'Status',
	ui: 'UI',
};

function component(target: string, { shapes }: Drawing) {
	const { ink, shade } = layers(shapes, false, !padded.has(target));
	return `<script lang="ts">\n\timport Symbol from '../src/Symbol.svelte';\n\timport type { SymbolProps } from '../src/props.ts';\n\n\tlet props: SymbolProps = $props();\n</script>\n\n<Symbol {...props} ink="${ink}" shade="${shade}" />\n`;
}

function indexTheme() {
	const folders = Object.keys(CONTEXTS).map(folder => `symbolic/${folder}`);
	const sections = Object.entries(CONTEXTS).map(([folder, context]) =>
		`[symbolic/${folder}]\nContext=${context}\nSize=16\nMinSize=8\nMaxSize=512\nType=Scalable\n`);
	return `[Icon Theme]\nName=Mochi\nComment=Luft's symbolic icons\nInherits=Adwaita,hicolor\nDirectories=${folders.join(',')}\n\n${sections.join('\n')}`;
}

async function outputs() {
	const files = new Map([['theme/index.theme', indexTheme()]]);
	const drawn = await drawings([...Object.keys(CONTEXTS), 'app', ...SHELL]);
	const drawingOf = (name: string, target: string) => {
		const drawing = drawn.get(target);
		if (!drawing) throw new Error(`${name} points at ${target}, which isn't drawn`);
		return drawing;
	};
	for (const [name, { context, shapes }] of drawn) {
		if (SHELL.includes(context)) files.set(`theme/symbolic/${basename(context)}/${name}.svg`, `${icon(name, shapes)}\n`);
	}
	const themed = [...drawn].filter(([, { context }]) => context in CONTEXTS);
	const named = [...themed, ...[...await aliases()].map(([alias, target]): [string, Drawing] => [alias, drawingOf(alias, target)])];
	for (const [name, { context, shapes }] of named) {
		files.set(`theme/symbolic/${context}/${name}-symbolic.svg`, `${icon(name, shapes)}\n`);
		if (MIRRORED.has(name)) files.set(`theme/symbolic/${context}/${name}-symbolic-rtl.svg`, `${icon(name, shapes, true)}\n`);
	}
	for (const [name, target] of await components()) files.set(`icons/${name}.svelte`, component(target, drawingOf(name, target)));
	return files;
}

function written(dir: string): string[] {
	if (!existsSync(join(ROOT, dir))) return [];
	return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(entry => {
		const path = `${dir}/${entry.name}`;
		return entry.isDirectory() ? written(path) : [path];
	});
}

const files = await outputs();
const stale: string[] = [];
for (const [path, contents] of files) {
	const file = Bun.file(join(ROOT, path));
	if (await file.exists() && await file.text() === contents) continue;
	if (checking) stale.push(path);
	else await Bun.write(file, contents);
}
for (const path of OUTPUTS.flatMap(dir => written(dir)).filter(path => !files.has(path))) {
	if (checking) stale.push(path);
	else rmSync(join(ROOT, path));
}
if (stale.length) {
	console.error(`These icons don't match Kontur's drawings; run \`bun run build\` in packages/symbols:\n${stale.join('\n')}`);
	process.exit(1);
}
