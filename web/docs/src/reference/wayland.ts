import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { code, inline, table, writePage } from './page';

type Node = Record<string, unknown>;

const PROTOCOLS = [
	'kestrel-access-v1.xml',
	'kestrel-activation-v1.xml',
	'kestrel-alert-shell-v1.xml',
	'kestrel-alert-v1.xml',
	'kestrel-area-capture-v1.xml',
	'kestrel-color-v1.xml',
	'kestrel-decoration-v1.xml',
	'kestrel-display-power-v1.xml',
	'kestrel-glass-v1.xml',
	'kestrel-input-mode-v1.xml',
	'kestrel-input-sources-v1.xml',
	'kestrel-lock-v1.xml',
	'kestrel-motion-v1.xml',
	'kestrel-pens-v1.xml',
	'kestrel-remote-input-v1.xml',
	'kestrel-screen-sharing-v1.xml',
	'kestrel-shortcuts-v1.xml',
	'kestrel-swipes-v1.xml',
	'kestrel-toplevel-control-v1.xml',
	'kestrel-window-overlap-v1.xml',
	'kestrel-window-preview-v1.xml',
	'kestrel-window-recordings-v1.xml',
	'kestrel-window-v1.xml',
	'kestrel-workspaces-v1.xml'
];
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

function kestrelRevision(repository: string): string {
	const env = readFileSync(join(repository, 'desktop/versions.env'), 'utf8');
	const match = /^KESTREL_REV=(\S+)$/m.exec(env);
	return match?.[1] ?? 'main';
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
	const rev = kestrelRevision(repository);
	const entries = await Promise.all(
		PROTOCOLS.map(async (file): Promise<[string, string]> => {
			const response = await fetch(`https://raw.githubusercontent.com/Lantharos/Kestrel/${rev}/protocols/${file}`);
			if (!response.ok) throw new Error(`${file}: ${response.status} from Kestrel`);
			return [file, await response.text()];
		})
	);
	return new Map(entries);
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
