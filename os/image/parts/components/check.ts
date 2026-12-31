import { dirname, join, normalize, relative, resolve } from 'node:path';

import { MANIFEST } from './manifest';
import { checkoutTree, components, partNames, partReach, within, workspacePackages } from './sources';

const root = resolve(import.meta.dir, '../../../..');
const CODE = /\.(ts|js|mjs|svelte)$/;
const IMPORTS = [
  /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g,
  /new URL\(\s*['"]([^'"]+)['"],\s*import\.meta\.url/g,
  /import\.meta\.dir(?:name)?,\s*['"]([^'"]+)['"]/g,
];
const RUST_INCLUDES = /include(?:_str|_bytes)?!\(\s*"([^"]+)"/g;
const RUST_CRATE_PATHS = /env!\("CARGO_MANIFEST_DIR"\),\s*"\/([^"]+)"/g;

const listed = Bun.spawnSync(['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root });
const tree = checkoutTree(root, listed.stdout.toString().split('\0').filter(Boolean));
const packages = workspacePackages(tree);

const inside = (path: string, dirs: string[]) => dirs.some((dir) => within(path, dir));
/** Whether all of a file or folder is in `paths`, or the part of it the build reads. */
const given = (path: string, paths: string[]) => inside(path, paths) || paths.some((listed) => within(listed, path));

function existing(path: string) {
  const candidates = [path, path.replace(/\.js$/, '.ts'), `${path}.ts`, `${path}.js`, `${path}/index.ts`, `${path}/index.js`];
  return candidates.find((candidate) => tree.has(candidate));
}

const found = (file: string, pattern: RegExp) => [...tree.read(file).matchAll(pattern)].map((match) => match[1]);

function crateOf(file: string): string {
  const dir = dirname(file);
  return tree.has(join(dir, 'Cargo.toml')) ? dir : crateOf(dir);
}

const fromCrate = (file: string) => found(file, RUST_CRATE_PATHS).map((path) => `./${relative(dirname(file), join(crateOf(file), path))}`);

function specifiers(file: string, reached: ReturnType<typeof partReach>) {
  if (file.endsWith('.rs')) return inside(file, reached.crates) ? [...found(file, RUST_INCLUDES), ...fromCrate(file)] : [];
  if (!inside(file, reached.packages)) return [];
  return CODE.test(file) ? IMPORTS.flatMap((pattern) => found(file, pattern)) : [];
}

function target(file: string, specifier: string) {
  if (specifier.startsWith('.')) return existing(normalize(join(dirname(file), specifier)));
  const name = specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/');
  return packages.get(name);
}

function outsideReads(part: string) {
  const reached = partReach(tree, part);
  return tree.files
    .filter((file) => inside(file, reached.sources))
    .flatMap((file) =>
      specifiers(file, reached).flatMap((specifier) => {
        const read = target(file, specifier);
        if (!read) return [];
        return given(read, specifier.startsWith('.') ? reached.sources : reached.packages) ? [] : [`${part}: ${file} reads ${read}, which no ${MANIFEST} of the part lists`];
      }),
    );
}

function missingFiles() {
  return components(tree).flatMap((component) =>
    [...component.files.map((entry) => entry.from), ...Object.values(component.generated)].flatMap((from) => {
      const matches = [...new Bun.Glob(from).scanSync({ cwd: join(root, component.dir) })];
      return matches.length > 0 ? [] : [`${component.dir}/${MANIFEST} installs ${from}, which doesn't exist`];
    }),
  );
}

function missingApps() {
  return partNames(tree).flatMap((part) => {
    if (!part.startsWith('app-')) return [];
    const name = part.slice('app-'.length);
    const app = new Bun.Glob(`apps/*/${name}/App.toml`);
    return tree.files.some((file) => app.match(file)) ? [] : [`${part} builds the Sabine app ${name}, which has no App.toml`];
  });
}

const problems = [...missingFiles(), ...missingApps(), ...partNames(tree).flatMap(outsideReads)];

if (problems.length > 0) {
  problems.forEach((problem) => console.error(problem));
  console.error(`
Each part of the image is built from only the sources its components' ${MANIFEST} files name, with the
crates and workspace packages they depend on. Add what the build reads to \`sources\` in the component's ${MANIFEST}.
See https://docs.luft.computer/inside/building/#what-goes-into-a-part.`);
  process.exit(1);
}
console.log(`The ${partNames(tree).length} parts read only the sources their components list`);
