import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { git } from '../affected/range';
import { INTROSPECTION } from './sources';
import { parse } from './introspection';
import type { Reference } from './references';

function repository(name: string, revision: string): string {
	const sibling = join('..', name.toLowerCase());
	const available = (path: string) => git('-C', path, 'cat-file', '-e', revision) !== undefined;
	if (available(sibling)) return sibling;
	const cache = join('target', 'dbus-desktop', name);
	if (!available(cache)) {
		git('init', '--bare', '--quiet', cache);
		if (git('-C', cache, 'fetch', '--depth=1', '--quiet', `https://github.com/Lantharos/${name}.git`, revision) === undefined) {
			throw new Error(`Cannot fetch ${name} at ${revision}`);
		}
	}
	return cache;
}

export function desktopInterfaces(): Reference[] {
	const pins = readFileSync('desktop/versions.env', 'utf8').split('\n');
	return ['Kestrel', 'Roof'].flatMap((name) => {
		const key = `${name.toUpperCase()}_REV=`;
		const revision = pins.find((line) => line.startsWith(key))?.slice(key.length);
		if (!revision || !/^[a-f0-9]{40}$/.test(revision)) throw new Error(`Missing ${name} revision`);
		const repo = repository(name, revision);
		const files = git('-C', repo, 'ls-tree', '-r', '--name-only', revision, INTROSPECTION);
		if (!files) throw new Error(`No interface descriptions for ${name} at ${revision}`);
		return files.split('\n').filter((file) => file.endsWith('.xml') && !file.includes('/proxies/')).flatMap((file) => {
			const source = `${name} ${revision} ${file}`;
			const xml = git('-C', repo, 'show', `${revision}:${file}`);
			if (!xml) throw new Error(`Cannot read ${source}`);
			return parse(xml).map((definition) => ({ source, definition }));
		});
	});
}
