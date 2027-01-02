import { basename, join } from 'node:path';

import { reachedLock } from '../../../os/image/parts/components/lockfile';
import { folderSources, type Tree } from '../../../os/image/parts/components/sources';
import { prunedWorkspace } from '../../../os/image/parts/stages/workspace';

/** The workspace of the store apps on Adler, which the rest of the repository's workspaces leave out. */
const WORKSPACE = 'apps/store';
const FILES = ['Cargo.toml', 'Cargo.lock', 'package.json', 'bun.lock'].map((name) => join(WORKSPACE, name));
/** The repositories it builds with, from beside this one. */
const SIBLINGS = ['../../../adler', '../../../kontur'];
const REVISIONS = 'desktop/versions.env';
const UNUSED_REVISION = /^ROOF_REV=.*\n/m;

export function adlerApps(tree: Tree): string[] {
  if (!tree.has(`${WORKSPACE}/Cargo.toml`)) return [];
  const { workspace } = Bun.TOML.parse(tree.read(`${WORKSPACE}/Cargo.toml`)) as { workspace: { members: string[] } };
  return workspace.members.map((name) => join(WORKSPACE, name));
}

export const adlerSources = (tree: Tree, folder: string) => [...folderSources(tree, folder), ...FILES, REVISIONS];

/** What the shared files among `adlerSources` say about the app in `folder`, and not about the other apps. */
export function adlerShared(tree: Tree, folder: string): Record<string, string> {
  const app = basename(folder);
  const [cargo, lock, packages, bunLock] = FILES;
  const member = (dir: string) => {
    if (dir === app) return tree.read(`${folder}/Cargo.toml`);
    return dir.startsWith('../') ? '' : undefined;
  };
  const pruned = prunedWorkspace(tree.read(cargo), tree.read(lock), member);
  const { workspace, ...manifest } = Bun.TOML.parse(pruned.manifest) as { workspace: Record<string, unknown> };
  return {
    [cargo]: JSON.stringify({ ...manifest, workspace: { ...workspace, exclude: undefined } }),
    [lock]: pruned.lock,
    [packages]: JSON.stringify(JSON.parse(tree.read(packages)).devDependencies),
    [bunLock]: reachedLock(tree.read(bunLock), [app, ...SIBLINGS]),
    [REVISIONS]: tree.read(REVISIONS).replace(UNUSED_REVISION, ''),
  };
}

export const isAdlerApp = (tree: Tree, folder: string) => adlerApps(tree).includes(folder);
