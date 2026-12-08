import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { code, table, writePage } from './page';

type Node = Record<string, unknown>;
type Served = { service: string; definition: Node };

const OWN = /^com\.lantharos\./;
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '', isArray: (name) => ['interface', 'method', 'signal', 'property', 'arg'].includes(name) });

const list = (node: Node, key: string) => (node[key] as Node[] | undefined) ?? [];
const interfacesIn = (file: string) => list(parser.parse(readFileSync(file, 'utf8')).node as Node, 'interface').filter((item) => OWN.test(String(item.name)));
const args = (items: Node[]) => items.map((arg) => code(arg.name ? `${arg.name}: ${arg.type}` : String(arg.type))).join(', ');

function collect(introspection: string, kestrelInterfaces: string): Served[] {
	const served: Served[] = [];
	for (const service of readdirSync(introspection).sort())
		for (const file of readdirSync(join(introspection, service)).filter((file) => file.endsWith('.xml')))
			for (const definition of interfacesIn(join(introspection, service, file))) served.push({ service, definition });
	const known = new Set(served.map(({ definition }) => definition.name));
	if (existsSync(kestrelInterfaces))
		for (const file of readdirSync(kestrelInterfaces).filter((file) => OWN.test(file)))
			for (const definition of interfacesIn(join(kestrelInterfaces, file))) if (!known.has(definition.name)) served.push({ service: 'kestrel', definition });
	return served;
}

function render(definition: Node) {
	const direction = (method: Node, way: string) => list(method, 'arg').filter((arg) => (arg.direction ?? 'in') === way);
	return [
		`## ${definition.name}`,
		table(['Method', 'Takes', 'Returns'], list(definition, 'method').map((method) => [code(String(method.name)), args(direction(method, 'in')), args(direction(method, 'out'))])),
		table(['Signal', 'Carries'], list(definition, 'signal').map((signal) => [code(String(signal.name)), args(list(signal, 'arg'))])),
		table(['Property', 'Type', 'Access'], list(definition, 'property').map((property) => [code(String(property.name)), code(String(property.type)), String(property.access)]))
	]
		.filter(Boolean)
		.join('\n\n');
}

export function writeInterfaces(introspection: string, kestrelInterfaces: string, output: string) {
	const byService = Map.groupBy(collect(introspection, kestrelInterfaces), ({ service }) => service);
	for (const [service, unsorted] of byService) {
		const served = unsorted.toSorted((first, second) => String(first.definition.name).localeCompare(String(second.definition.name)));
		const names = new Intl.ListFormat('en').format(served.map(({ definition }) => code(String(definition.name))));
		writePage(output, service, service, `The D-Bus interfaces ${service} serves.`, [`${code(service)} serves ${names}. How Luft's services name their errors is in [D-Bus interfaces](/build/dbus/).`, ...served.map(({ definition }) => render(definition))]);
	}
}
