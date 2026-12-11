import { appendFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { isUnitPath } from '../units/units';
import { touchesDbus } from './dbus';
import { covers, Graph } from './graph';
import { withTranslations } from './i18n';
import { touchesKestrel } from './kestrel';
import { changedFiles, git, resolveRange } from './range';
import { buildRust, type Crate, packageArguments, workspaceChanges } from './rust';
import { buildWeb, touchesInstall } from './web';

process.chdir(git('rev-parse', '--show-toplevel')!);

const RUNS_EVERYTHING = ['.github/workflows/checks.yml', 'os/image/parts/stages/workspace.ts', relative(process.cwd(), import.meta.dir)];
const UNIT_CHECK = relative(process.cwd(), join(import.meta.dir, '../units'));
const COMPOSITOR = ['kestrel/compositor', 'packages/identity/sandbox-cases.ini'];
const PERMISSIONS = ['kestrel/ui/src/extensions/api/v1/types.ts', '.github/scripts/store/permissions.ts'];

const files = git('ls-files')!.split('\n');
const graph = new Graph();
const crates = buildRust(graph, files);
const webTargets = buildWeb(graph, files);

function plan(changes: { base: string; files: string[] } | undefined): { crates: Crate[]; web: string[]; kestrel: boolean; units: boolean; compositor: boolean; dbus: boolean; permissions: boolean } {
	if (!changes || changes.files.some((file) => RUNS_EVERYTHING.some((path) => covers(path, file)))) return { crates, web: webTargets, kestrel: true, units: true, compositor: true, dbus: true, permissions: true };
	const affected = graph.affected([...changes.files, ...workspaceChanges(crates, changes.files, changes.base)]);
	return {
		crates: crates.filter((crate) => affected.has(crate.dir)),
		web: touchesInstall(changes.files) ? webTargets : withTranslations(webTargets.filter((dir) => affected.has(dir)), changes.files),
		kestrel: touchesKestrel(changes.files, affected),
		units: changes.files.some((file) => isUnitPath(file) || covers(UNIT_CHECK, file)),
		compositor: changes.files.some((file) => COMPOSITOR.some((path) => covers(path, file))),
		dbus: touchesDbus(changes.files),
		permissions: changes.files.some((file) => PERMISSIONS.includes(file)),
	};
}

const runs = plan(changedFiles(resolveRange(process.argv.slice(2))));
const linux = runs.crates.filter((crate) => !crate.targetsUefi);
const nonApps = linux.filter((crate) => !crate.buildsOnSabine);
const groups = [
	{ name: 'apps', packages: packageArguments(linux.filter((crate) => crate.buildsOnSabine)) },
	{ name: 'kestrel', packages: packageArguments(nonApps.filter((crate) => crate.dir.startsWith('kestrel/') || crate.dir.startsWith('sushi/'))) },
	{ name: 'services', packages: packageArguments(nonApps.filter((crate) => crate.dir.startsWith('services/'))) },
	{ name: 'system', packages: packageArguments(nonApps.filter((crate) => !crate.dir.startsWith('kestrel/') && !crate.dir.startsWith('sushi/') && !crate.dir.startsWith('services/'))) },
].filter((group) => group.packages);
const outputs = {
	rust: JSON.stringify(groups),
	uefi: packageArguments(runs.crates.filter((crate) => crate.targetsUefi)),
	windows: packageArguments(runs.crates.filter((crate) => crate.targetsWindows)),
	web: JSON.stringify(runs.web),
	kestrel: String(runs.kestrel),
	units: String(runs.units),
	compositor: String(runs.compositor),
	dbus: String(runs.dbus),
	permissions: String(runs.permissions),
};

const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
console.log(lines.join('\n'));
