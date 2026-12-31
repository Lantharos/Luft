import { readFileSync } from 'node:fs';

import { git } from '../affected/range';
import { PINS, pinned, repository } from '../affected/stack';
import { INTROSPECTION } from './sources';
import { parse } from './introspection';
import type { Reference } from './references';

export function desktopInterfaces(): Reference[] {
	const pins = readFileSync(PINS, 'utf8');
	return ['Kestrel', 'Roof'].flatMap((name) => {
		const revision = pinned(pins, name);
		const repo = repository(name, revision, 'snapshot');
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
