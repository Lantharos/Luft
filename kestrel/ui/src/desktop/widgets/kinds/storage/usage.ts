import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async');

const MEASURE_EVERY_US = 3600 * GLib.USEC_PER_SEC;

/** What takes room on the disk: `colour` keeps each kind of use in the same colour wherever it shows. */
export interface Use { name: string; bytes: number; colour: number; }

const special = (folder: GLib.UserDirectory) => GLib.get_user_special_dir(folder);
const home = GLib.get_home_dir();
const under = (...parts: string[]) => GLib.build_filenamev([home, ...parts]);

const KINDS: [string, () => (string | null)[]][] = [
  ['widgets-storage-apps', () => ['/var/lib/flatpak', under('.local', 'share', 'flatpak'), under('.var', 'app')]],
  ['widgets-storage-documents', () => [special(GLib.UserDirectory.DIRECTORY_DOCUMENTS)]],
  ['widgets-storage-pictures', () => [special(GLib.UserDirectory.DIRECTORY_PICTURES)]],
  ['widgets-storage-music', () => [special(GLib.UserDirectory.DIRECTORY_MUSIC)]],
  ['widgets-storage-videos', () => [special(GLib.UserDirectory.DIRECTORY_VIDEOS)]],
  ['widgets-storage-downloads', () => [special(GLib.UserDirectory.DIRECTORY_DOWNLOAD)]],
];

export const OTHER_COLOUR = KINDS.length;

let measured: { at: number; uses: Use[] } | null = null;
let measuring: Promise<Use[]> | null = null;

async function measure(): Promise<Use[]> {
  const folders = KINDS.map(([name, paths]) => ({ name, paths: paths().filter((path): path is string => !!path && path !== home && GLib.file_test(path, GLib.FileTest.IS_DIR)) }));
  const paths = folders.flatMap(folder => folder.paths);
  if (!paths.length) return [];
  const du = Gio.Subprocess.new(['du', '--summarize', '--block-size=1', '--one-file-system', '--', ...paths], Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
  const [out] = await du.communicate_utf8_async(null, null);
  const sizes = new Map((out ?? '').trim().split('\n').map(line => {
    const tab = line.indexOf('\t');
    return [line.slice(tab + 1), Number(line.slice(0, tab))] as const;
  }));
  return folders.map(({ name, paths: own }, colour) => ({ name, colour, bytes: own.reduce((sum, path) => sum + (sizes.get(path) ?? 0), 0) }));
}

/** How much the apps and each of the folders in the home folder take, measured out of process at most once an hour. */
export function usage(): Promise<Use[]> {
  if (measured && GLib.get_monotonic_time() - measured.at < MEASURE_EVERY_US) return Promise.resolve(measured.uses);
  measuring ??= measure().then(uses => {
    measured = { at: GLib.get_monotonic_time(), uses };
    return uses;
  }).finally(() => {
    measuring = null;
  });
  return measuring;
}
