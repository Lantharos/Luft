import { dirname } from 'node:path';

import { $ } from 'bun';

import { reachedLock } from '../../../os/image/parts/components/lockfile';
import { folderSources, listedTree, type Tree, within } from '../../../os/image/parts/components/sources';
import { prunedWorkspace } from '../../../os/image/parts/stages/workspace';
import { adlerShared, adlerSources, isAdlerApp } from './adler';

type Snapshot = { objects: Map<string, string>; tree: Tree };

const NOTES_LIMIT = 40;
const snapshots = new Map<string, Snapshot>();

function git(...args: string[]) {
  const result = Bun.spawnSync(['git', ...args]);
  if (!result.success) throw new Error(`git ${args.join(' ')} failed: ${result.stderr.toString()}`);
  return result.stdout.toString();
}

function snapshot(commit: string) {
  const cached = snapshots.get(commit);
  if (cached) return cached;
  const { objects, tree } = listedTree('.', git('ls-tree', '-r', '-t', '-z', commit));
  const read = (path: string) => git('show', `${commit}:${path}`);
  const taken = { objects, tree: { ...tree, read } };
  snapshots.set(commit, taken);
  return taken;
}

function workspaceFiles({ tree }: Snapshot, sources: string[]): Record<string, string> {
  const files: Record<string, string> = {};
  if (sources.includes('bun.lock')) {
    const { workspaces, ...manifest } = JSON.parse(tree.read('package.json'));
    files['package.json'] = JSON.stringify(manifest);
    files['bun.lock'] = reachedLock(tree.read('bun.lock'), sources);
  }
  if (!sources.includes('Cargo.toml')) return files;
  const copied = (path: string) => tree.has(path) && sources.some((source) => within(path, source));
  const member = (dir: string) => (copied(`${dir}/Cargo.toml`) ? tree.read(`${dir}/Cargo.toml`) : undefined);
  const workspace = prunedWorkspace(tree.read('Cargo.toml'), tree.read('Cargo.lock'), member);
  return { ...files, 'Cargo.toml': workspace.manifest, 'Cargo.lock': workspace.lock };
}

/** What's beside a store folder is shared by all of them, and only what the folder itself needs ends up in what it builds. */
function besideFiles({ tree }: Snapshot, folder: string): Record<string, string> {
  if (isAdlerApp(tree, folder)) return adlerShared(tree, folder);
  const path = `${dirname(folder)}/package.json`;
  return tree.has(path) ? { [path]: JSON.stringify(JSON.parse(tree.read(path)).dependencies) } : {};
}

export function sourceKey(commit: string, folder: string) {
  const taken = snapshot(commit);
  if (!taken.tree.has(folder)) return undefined;
  const sources = isAdlerApp(taken.tree, folder) ? adlerSources(taken.tree, folder) : folderSources(taken.tree, folder);
  const read = { ...workspaceFiles(taken, sources), ...besideFiles(taken, folder) };
  const hash = new Bun.CryptoHasher('sha256');
  for (const path of sources) hash.update(`${path} ${read[path] ?? taken.objects.get(path)}\n`);
  return hash.digest('hex');
}

export async function changesBetween(since: string, until: string, folder: string) {
  const subjects = (await $`git log --no-merges --format=%s -n ${NOTES_LIMIT} ${since}..${until} -- ${folder}`.text()).trim();
  return subjects ? subjects.split('\n').map((subject) => `- ${subject}`).join('\n') : '';
}

export const head = () => git('rev-parse', 'HEAD').trim();
