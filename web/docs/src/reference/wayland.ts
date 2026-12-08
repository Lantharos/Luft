import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { code, inline, table, writePage } from './page';

type Node = Record<string, unknown>;

const PROTOCOLS = 'src/wayland/protocol';
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '', isArray: (name) => ['interface', 'request', 'event', 'enum', 'entry', 'arg'].includes(name) });

const list = (node: Node, key: string) => (node[key] as Node[] | undefined) ?? [];
const text = (description: unknown) => (typeof description === 'object' && description ? inline(String((description as Node)['#text'] ?? '')) : '');
const summary = (node: Node) => inline(String((node.description as Node | undefined)?.summary ?? node.summary ?? ''));
const sentence = (words: string) => (words ? `${words[0].toUpperCase()}${words.slice(1)}.` : '');

function argTable(args: Node[]) {
	const described = args.some((arg) => summary(arg));
	const row = (arg: Node) => [code(String(arg.name)), argType(arg), ...(described ? [summary(arg)] : [])];
	return table(['Argument', 'Type', ...(described ? [''] : [])], args.map(row));
}

function assemble(compositor: string): string {
	const tree = mkdtempSync(join(tmpdir(), 'luft-protocols-'));
	const series = readFileSync(join(compositor, 'series'), 'utf8').split('\n').filter(Boolean);
	for (const patch of series) {
		const applied = Bun.spawnSync(['git', 'apply', `--include=${PROTOCOLS}/kestrel-*`, join(compositor, 'patches', patch)], { cwd: tree });
		if (applied.exitCode !== 0) throw new Error(`${patch}: ${applied.stderr}`);
	}
	return tree;
}

function argType(arg: Node) {
	const kind = arg.interface ? `${arg.type} ${arg.interface}` : arg.enum ? `${arg.type} (${arg.enum})` : String(arg.type);
	return code(arg['allow-null'] === 'true' ? `${kind}, or null` : kind);
}

function messages(heading: string, items: Node[]) {
	if (items.length === 0) return '';
	return [
		`### ${heading}`,
		...items.map((item) =>
			[`#### ${item.name}${item.type === 'destructor' ? ' (destructor)' : ''}`, text(item.description) || summary(item), argTable(list(item, 'arg'))]
				.filter(Boolean)
				.join('\n\n')
		)
	].join('\n\n');
}

function enums(items: Node[]) {
	if (items.length === 0) return '';
	return [
		'### Enums',
		...items.map((item) => [`#### ${item.name}`, text(item.description), table(['Entry', 'Value', ''], list(item, 'entry').map((entry) => [code(String(entry.name)), String(entry.value), summary(entry)]))].filter(Boolean).join('\n\n'))
	].join('\n\n');
}

export function writeProtocols(compositor: string, output: string) {
	const tree = assemble(compositor);
	try {
		for (const file of readdirSync(join(tree, PROTOCOLS))) {
			const protocol = parser.parse(readFileSync(join(tree, PROTOCOLS, file), 'utf8')).protocol as Node;
			const interfaces = list(protocol, 'interface');
			const name = basename(file, '.xml');
			const description = sentence(summary(interfaces[0]));
			writePage(output, name, name, description, [
				text(protocol.description) || description,
				...interfaces.map((item) => [`## ${item.name}`, `Version ${item.version}.`, text(item.description), messages('Requests', list(item, 'request')), messages('Events', list(item, 'event')), enums(list(item, 'enum'))].filter(Boolean).join('\n\n'))
			]);
		}
	} finally {
		rmSync(tree, { recursive: true });
	}
}
