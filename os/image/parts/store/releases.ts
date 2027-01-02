import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runsOn, sabineOf } from './sabine';

type Artifact = { platform: string; kind: string; url: string; size: number; sha256: string };
type Release = { version: string; published: string; requires?: { sabine?: string }; artifacts: Artifact[] };
type Listing = { id: string; releases: Release[] } & Record<string, unknown>;
type Preinstall = { id: string; replaces?: string };

const INDEX = 'https://dl.schelf.store/index/v1/apps';
const PLATFORM = 'linux-x86_64';
const PREINSTALL = '/usr/share/luft/preinstall/store';
/** The kinds of file Schelf installs, and the mode each has in the image: an AppImage unpacks itself. */
const MODES: Record<string, number> = { archive: 0o644, appimage: 0o755 };

async function listing(id: string): Promise<Listing | undefined> {
  const response = await fetch(`${INDEX}/${id}.json`);
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`schelf.store answered ${response.status} for ${id}`);
  return response.json();
}

const artifact = (release: Release) =>
  release.artifacts.find((artifact) => artifact.platform === PLATFORM && artifact.kind in MODES);

const newest = (runs: (release: Release) => boolean, listing?: Listing) =>
  listing?.releases.filter((release) => artifact(release) && runs(release)).sort((a, b) => b.published.localeCompare(a.published))[0];

async function resolve(sabineTag: string) {
  const sabine = await sabineOf(sabineTag);
  const runs = (release: Release) => runsOn(sabine, release);
  const { preinstall } = Bun.TOML.parse(await Bun.file(join(import.meta.dir, 'apps.toml')).text()) as { preinstall: Preinstall[] };
  const chosen = await Promise.all(preinstall.map(async (app) => ({ app, release: newest(runs, await listing(app.id)) })));
  const found = chosen.flatMap(({ app, release }) => (release ? [[app.id, release.version, app.replaces].filter(Boolean).join('=')] : []));
  console.log(found.join(' '));
}

async function stage(destdir: string, versions: string) {
  const folder = join(destdir, PREINSTALL);
  mkdirSync(folder, { recursive: true });
  for (const pinned of versions.split(',')) {
    const [id, version] = pinned.split('=');
    const found = await listing(id);
    const release = found?.releases.find((candidate) => candidate.version === version);
    const file = release && artifact(release);
    if (!found || !release || !file) throw new Error(`schelf.store has no ${id} ${version} for this image`);
    const bytes = new Uint8Array(await (await fetch(`${file.url}?via=image`)).arrayBuffer());
    if (bytes.length !== file.size || createHash('sha256').update(bytes).digest('hex') !== file.sha256) {
      throw new Error(`${file.url} isn't the file schelf.store published for ${id} ${version}`);
    }
    writeFileSync(join(folder, file.url.split('/').at(-1)!), bytes, { mode: MODES[file.kind] });
    writeFileSync(join(folder, `${id}.json`), JSON.stringify({ ...found, releases: [release] }));
  }
}

const [command, ...args] = process.argv.slice(2);
if (command === 'resolve' && args.length === 1) await resolve(args[0]);
else if (command === 'stage' && args.length === 2) await stage(args[0], args[1]);
else throw new Error('Usage: releases.ts resolve SABINE_TAG | stage DESTDIR ID=VERSION,...');
