import { readFileSync } from 'node:fs';

import { Glob } from 'bun';

import { embedded, type Interface } from './introspection';

export type Role = 'exported' | 'proxy' | 'document' | 'copy';

export type Occurrence = { file: string; role: Role; tooling: boolean; exporting: boolean; definition: Interface };

export const INTROSPECTION = 'packages/dbus/introspection';

const SCANNED = /\.(xml|ts|js|py|c|rs|sh|patch)$/;
const SKIPPED = ['**/node_modules/**', 'web/**', '.github/**', '**/*.gschema.xml', '**/*.metainfo.xml', '**/*.d.ts'].map((pattern) => new Glob(pattern));
const TOOLING = ['**/fixtures/**', '**/tools/**', '**/vm/**', '**/tests/**'].map((pattern) => new Glob(pattern));
const DOCUMENT = new Glob('**/data/**/com.lantharos.*.xml');
const EXPORTS = /register_object|serve_at|object_server/;

function role(file: string): Role {
	if (file.startsWith('packages/dbus/external/')) return 'exported';
	if (file.startsWith(`${INTROSPECTION}/`)) return file.includes('/proxies/') ? 'proxy' : 'exported';
	if (DOCUMENT.match(file)) return 'document';
	return 'copy';
}

export function occurrences(files: string[]): Occurrence[] {
	const found: Occurrence[] = [];
	for (const file of files) {
		if (!SCANNED.test(file) || SKIPPED.some((glob) => glob.match(file))) continue;
		const text = readFileSync(file, 'utf8');
		if (!text.includes('<interface')) continue;
		const tooling = TOOLING.some((glob) => glob.match(file));
		for (const definition of embedded(file, text)) {
			const exporting = !file.endsWith('.xml') && EXPORTS.test(text);
			found.push({ file, role: role(file), tooling, exporting, definition });
		}
	}
	return found;
}
