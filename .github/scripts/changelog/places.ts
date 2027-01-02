import { git } from '../affected/range';
import type { Place } from './sections';

const UNSEEN = [
	/^\.github\//,
	/^web\//,
	/^os\/dev\//,
	/^desktop\/(tools\/|versions\.env$)/,
	/^os\/image\/(build|throwaway-keys)\.sh$/,
	/^os\/image\/parts\/(key\.ts|components\/|stages\/workspace)/,
	/(^|\/)(vm|tests?)(\/|\.rs$)/,
	/\.(test|spec)\.[cm]?[jt]s$/,
	/\.md$/,
];

const DESKTOP: Place = { area: 'desktop', title: 'Desktop' };
const SYSTEM: Place = { area: 'system', title: 'System' };
const INSTALLING: Place = { area: 'installing', title: 'Installing' };

const appNames = new Map<string, string>();

function app(folder: string): Place {
	if (!appNames.has(folder)) {
		const described = [`apps/system/${folder}/App.toml`, `apps/store/${folder}/App.toml`, `apps/system/${folder}/data/com.lantharos.${folder}.desktop`];
		const text = described.map((path) => git('show', `HEAD:${path}`)).find((shown) => shown) ?? '';
		appNames.set(folder, /^name ?= ?"?([^"\n]+)"?$/im.exec(text)?.[1] ?? folder);
	}
	return { area: 'apps', title: appNames.get(folder)! };
}

export function place(path: string): Place | undefined {
	if (UNSEEN.some((pattern) => pattern.test(path))) return undefined;
	if (path.startsWith('desktop/')) return DESKTOP;
	if (/^(apps\/(system\/|store\/)?(setup|meet)|os\/iso)\//.test(path)) return INSTALLING;
	const folder = /^apps\/(?:system\/|store\/)?([^/]+)\//.exec(path)?.[1];
	if (folder) return app(folder);
	if (path.startsWith('os/image/parts/helium/')) return { area: 'apps', title: 'Helium' };
	if (/^(services|security|os|sushi|packages)\//.test(path) || path === 'Cargo.toml') return SYSTEM;
	return undefined;
}

export function stackPlace(path: string): Place | undefined {
	return /^(app|crates|icons|locales|packages|protocols|src)\//.test(path) && !UNSEEN.some((pattern) => pattern.test(path)) ? DESKTOP : undefined;
}
