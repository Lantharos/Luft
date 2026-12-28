import { join } from 'node:path';

import { git } from './range';

export const PINS = 'desktop/versions.env';

type Depth = 'snapshot' | 'history';

const FETCH: Record<Depth, string> = { snapshot: '--depth=1', history: '--filter=blob:none' };

export function pinned(pins: string, name: string): string {
	const revision = new RegExp(`^${name.toUpperCase()}_REV=([a-f0-9]{40})$`, 'm').exec(pins)?.[1];
	if (!revision) throw new Error(`Missing ${name} revision`);
	return revision;
}

export function repository(name: string, revision: string, depth: Depth): string {
	const sibling = join('..', name.toLowerCase());
	const available = (path: string) => git('-C', path, 'cat-file', '-e', revision) !== undefined;
	if (available(sibling)) return sibling;
	const cache = join('target', 'stack', depth, name);
	if (!available(cache)) {
		git('init', '--bare', '--quiet', cache);
		if (git('-C', cache, 'fetch', FETCH[depth], '--quiet', `https://github.com/Lantharos/${name}.git`, revision) === undefined) {
			throw new Error(`Cannot fetch ${name} at ${revision}`);
		}
	}
	return cache;
}
