import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Glob } from 'bun';

import { loadComponent, manifestDirs } from '../../../os/image/parts/components/manifest';

export type Scope = 'system' | 'user';
export type Unit = { path: string; scope: Scope };

const UNIT_FILE = /\.service(?:\.in)?$/;
const SERVICE_SECTION = /^\[Service\]$/m;
const ELSEWHERE = ['**/vm/**', '**/tools/check/**', 'os/org/template/**'].map((pattern) => new Glob(pattern));

const SCOPES: [string, Scope][] = [
	['desktop/data/system/*', 'system'],
	['desktop/data/session/*', 'user'],
	['desktop/data/*', 'user'],
	['os/image/files/usr/lib/dracut/**', 'system'],
	['os/image/files/usr/lib/systemd/system/*', 'system'],
	['os/image/files/usr/lib/systemd/user/*', 'user'],
	['os/iso/live/files/usr/lib/systemd/system/*', 'system'],
	['os/iso/live/files/usr/lib/dracut/**', 'system'],
	['security/data/**', 'system'],
];

const patterns = SCOPES.map(([pattern, scope]) => ({ glob: new Glob(pattern), scope }));

export const isUnitPath = (path: string) => UNIT_FILE.test(path) && !ELSEWHERE.some((glob) => glob.match(path));

function destinations(files: string[]) {
	const units = new Map<string, Scope>();
	for (const dir of manifestDirs(files)) {
		for (const { to, from } of loadComponent('.', dir).files) {
			const scope = to.match(/\/systemd\/(user|system)\//)?.[1];
			if (scope !== 'user' && scope !== 'system') continue;
			const path = join(dir, from);
			const sources = path.includes('*') ? new Glob(path).scanSync('.') : [path];
			for (const source of sources) units.set(source, scope);
		}
	}
	return units;
}

export function luftUnits(files: string[]): Unit[] {
	const installed = destinations(files);
	return files
		.filter((path) => isUnitPath(path) && existsSync(path) && SERVICE_SECTION.test(readFileSync(path, 'utf8')))
		.map((path) => {
			const scope = installed.get(path) ?? patterns.find(({ glob }) => glob.match(path))?.scope;
			if (!scope) throw new Error(`${path} isn't known to install as a system or a user unit. Add it to the scopes in ${import.meta.path}`);
			return { path, scope };
		});
}
