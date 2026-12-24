import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { code, inline, table, writePage } from './page';

type Node = Record<string, unknown>;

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

async function sources(repository: string): Promise<Map<string, string>> {
	const local = join(repository, '../kestrel/protocols');
	if (existsSync(local)) {
		return new Map(
			readdirSync(local)
				.filter((file) => file.endsWith('.xml'))
				.sort()
				.map((file) => [file, readFileSync(join(local, file), 'utf8')])
		);
	}
	const env = readFileSync(join(repository, 'desktop/versions.env'), 'utf8');
	const rev = /^KESTREL_REV=([a-f0-9]{40})$/m.exec(env)?.[1];
	if (!rev) throw new Error('Missing Kestrel revision in desktop/versions.env');

	const response = await fetch(`https://codeload.github.com/Lantharos/Kestrel/tar.gz/${rev}`);
	if (!response.ok) throw new Error(`Kestrel archive ${rev} returned HTTP ${response.status}`);
	const archive = new Bun.Archive(await response.arrayBuffer());
	const files = await archive.files('*/protocols/*.xml');
	if (!files.size) throw new Error(`No Wayland protocols in Kestrel ${rev}`);

	const protocols = new Map<string, string>();
	for (const [path, file] of files) protocols.set(basename(path), await file.text());
	return protocols;
}

export async function writeProtocols(repository: string, output: string) {
	for (const [file, xml] of await sources(repository)) {
		const protocol = parser.parse(xml).protocol as Node;
		const interfaces = list(protocol, 'interface');
		const name = basename(file, '.xml');
		const description = sentence(summary(interfaces[0]));
		writePage(output, name, name, description, [
			text(protocol.description) || description,
			...interfaces.map((item) => [`## ${item.name}`, `Version ${item.version}.`, text(item.description), messages('Requests', list(item, 'request')), messages('Events', list(item, 'event')), enums(list(item, 'enum'))].filter(Boolean).join('\n\n'))
		]);
	}
}
