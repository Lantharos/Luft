import { existsSync, readFileSync } from 'node:fs';

import { Glob } from 'bun';

export type Scope = 'system' | 'user';
export type Unit = { path: string; scope: Scope };

const UNIT_FILE = /\.service(?:\.in)?$/;
const SERVICE_SECTION = /^\[Service\]$/m;
const ELSEWHERE = ['**/vm/**', '**/tools/check/**', 'os/org/template/**'].map((pattern) => new Glob(pattern));

const SCOPES: [string, Scope][] = [
	['apps/system/setup/installer/data/*', 'system'],
	['apps/*/*/data/*', 'user'],
	['sushi/data/systemd/*', 'system'],
	['desktop/data/system/*', 'system'],
	['desktop/data/session/*', 'user'],
	['desktop/data/*', 'user'],
	['security/crates/greeter/data/*', 'system'],
	['security/crates/keyring/data/system/*', 'system'],
	['security/crates/keyring/data/user/*', 'user'],
	['services/watchdog/data/*', 'system'],
	['os/image/files/usr/lib/dracut/**', 'system'],
	['os/image/files/usr/lib/systemd/system/*', 'system'],
	['os/image/files/usr/lib/systemd/user/*', 'user'],
	['os/iso/live/files/usr/lib/systemd/system/*', 'system'],
	['os/iso/live/files/usr/lib/dracut/**', 'system'],
	['os/migration/*', 'system'],
	['security/data/**', 'system'],
	['services/accounts/data/*', 'user'],
	['services/handwriting/data/*', 'user'],
	['services/language/data/*', 'user'],
	['services/machines/guest/data/*', 'system'],
	['services/machines/data/*', 'user'],
	['services/speech/data/*', 'user'],
	['services/crashes/data/luft-crash-reports.service', 'user'],
	['services/windows/data/neighbor-notice.service', 'user'],
	['services/*/data/*', 'system'],
];

const patterns = SCOPES.map(([pattern, scope]) => ({ glob: new Glob(pattern), scope }));

export const isUnitPath = (path: string) => UNIT_FILE.test(path) && !ELSEWHERE.some((glob) => glob.match(path));

const scopeOf = (path: string) => patterns.find(({ glob }) => glob.match(path))?.scope;

export function luftUnits(files: string[]): Unit[] {
	return files
		.filter((path) => isUnitPath(path) && existsSync(path) && SERVICE_SECTION.test(readFileSync(path, 'utf8')))
		.map((path) => {
			const scope = scopeOf(path);
			if (!scope) throw new Error(`${path} isn't known to install as a system or a user unit. Add it to the scopes in ${import.meta.path}`);
			return { path, scope };
		});
}
