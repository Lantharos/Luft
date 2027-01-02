import { appendFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { loadComponent } from '../../../os/image/parts/components/manifest';
import { checkoutTree, partSources } from '../../../os/image/parts/components/sources';
import { adlerApps, adlerSources } from '../store/adler';
import { isUnitPath } from '../units/units';
import { touchesDbus } from './dbus';
import { covers, Graph } from './graph';
import { withTranslations } from './i18n';
import { changedFiles, git, resolveRange } from './range';
import { buildRust, type Crate, packageArguments, workspaceChanges } from './rust';
import { buildWeb, touchesInstall } from './web';

process.chdir(git('rev-parse', '--show-toplevel')!);

const RUNS_EVERYTHING = ['.github/workflows/checks.yml', 'os/image/parts/stages/workspace.ts', relative(process.cwd(), import.meta.dir)];
const UNIT_CHECK = relative(process.cwd(), join(import.meta.dir, '../units'));
const DESKTOP = ['desktop/image.toml', ...loadComponent('.', 'desktop').sources];
const STACK = ['.github/scripts/desktop.sh', 'desktop/stack', ...loadComponent('.', 'desktop/stack').sources];
const PERMISSIONS = ['packages/extension-api/v1.d.ts', '.github/scripts/store/permissions.ts'];

const files = git('ls-files')!.split('\n');
const tree = checkoutTree('.', files);
const ADLER = {
	native: ['packages/symbols', ...partSources(tree, 'native')],
	store: adlerApps(tree).flatMap((folder) => adlerSources(tree, folder)),
};
const ADLER_CHECK = ['.github/scripts/adler.sh', 'desktop/stack/siblings.sh', 'desktop/stack/checkout.sh'];
const graph = new Graph();
const crates = buildRust(graph, files);
const webTargets = buildWeb(graph, files);

function plan(changes: { base: string; files: string[] } | undefined): { crates: Crate[]; web: string[]; desktop: boolean; stack: boolean; adler: string[]; units: boolean; dbus: boolean; permissions: boolean } {
	if (!changes || changes.files.some((file) => RUNS_EVERYTHING.some((path) => covers(path, file)))) return { crates, web: webTargets, desktop: true, stack: true, adler: Object.keys(ADLER), units: true, dbus: true, permissions: true };
	const changed = [...changes.files, ...workspaceChanges(crates, changes.files, changes.base)];
	const affected = graph.affected(changed);
	return {
		crates: crates.filter((crate) => affected.has(crate.dir)),
		web: touchesInstall(changes.files) ? webTargets : withTranslations(webTargets.filter((dir) => affected.has(dir)), changes.files),
		desktop: changes.files.some((file) => DESKTOP.some((path) => covers(path, file))),
		stack: changed.some((file) => STACK.some((path) => covers(path, file))),
		adler: Object.entries(ADLER)
			.filter(([, sources]) => changes.files.some((file) => [...ADLER_CHECK, ...sources].some((path) => covers(path, file))))
			.map(([workspace]) => workspace),
		units: changes.files.some((file) => file.endsWith('/image.toml') || file === 'os/image/parts/components/manifest.ts' || isUnitPath(file) || covers(UNIT_CHECK, file)),
		dbus: touchesDbus(changes.files),
		permissions: changes.files.some((file) => PERMISSIONS.includes(file)),
	};
}

const runs = plan(changedFiles(resolveRange(process.argv.slice(2))));
const linux = runs.crates.filter((crate) => !crate.targetsUefi);
const nonApps = linux.filter((crate) => !crate.buildsOnSabine);
const groups = [
	{ name: 'apps', packages: packageArguments(linux.filter((crate) => crate.buildsOnSabine)) },
	{ name: 'desktop', packages: packageArguments(nonApps.filter((crate) => crate.dir.startsWith('desktop/') || crate.dir.startsWith('sushi/'))) },
	{ name: 'services', packages: packageArguments(nonApps.filter((crate) => crate.dir.startsWith('services/'))) },
	{ name: 'system', packages: packageArguments(nonApps.filter((crate) => !crate.dir.startsWith('desktop/') && !crate.dir.startsWith('sushi/') && !crate.dir.startsWith('services/'))) },
].filter((group) => group.packages);
const outputs = {
	rust: JSON.stringify(groups),
	uefi: packageArguments(runs.crates.filter((crate) => crate.targetsUefi)),
	windows: packageArguments(runs.crates.filter((crate) => crate.targetsWindows)),
	web: JSON.stringify(runs.web),
	desktop: String(runs.desktop),
	stack: String(runs.stack),
	adler: JSON.stringify(runs.adler),
	units: String(runs.units),
	dbus: String(runs.dbus),
	permissions: String(runs.permissions),
};

const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
console.log(lines.join('\n'));
