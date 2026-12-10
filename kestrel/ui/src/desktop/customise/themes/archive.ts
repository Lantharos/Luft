import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { BACKGROUND, KESTREL, LOOK, settingsOf, type Values } from '../look/settings.js';
import { allThemes, freeId, THEME_FILE, userFolder, writeTheme, type Theme } from './store.js';
import { readTar, Unreadable, writeTar, type Packed } from './tar.js';

export const EXTENSION = 'luft-theme';
const FOLDER = 'files';
const NAME_LENGTH = 200;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

type Kind = 'uri' | 'path';

const FILES: [string, string, Kind][] = [
  [KESTREL, 'wallpaper-shuffle', 'path'],
  [BACKGROUND, 'picture-uri', 'uri'],
  [BACKGROUND, 'picture-uri-dark', 'uri'],
  [KESTREL, 'live-wallpaper', 'uri'],
  [KESTREL, 'live-wallpaper-dark', 'uri'],
];

const sharedFolders = () => GLib.get_system_data_dirs().map(data => Gio.File.new_for_path(GLib.build_filenamev([data, 'backgrounds'])));
const wallpaperFolder = () => Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_PICTURES) ?? GLib.get_home_dir(), 'Wallpapers']));
const fileOf = (value: string, kind: Kind) => kind === 'uri' ? Gio.File.new_for_uri(value) : Gio.File.new_for_path(value);
const stored = (file: Gio.File, kind: Kind) => kind === 'uri' ? file.get_uri() : file.get_path()!;
const typeOf = (file: Gio.File) => file.query_file_type(Gio.FileQueryInfoFlags.NONE, null);

function* visibleFiles(folder: Gio.File): Generator<Gio.File> {
  const children = folder.enumerate_children('standard::name,standard::type,standard::is-hidden', Gio.FileQueryInfoFlags.NONE, null);
  for (let info = children.next_file(null); info; info = children.next_file(null))
    if (info.get_file_type() === Gio.FileType.REGULAR && !info.get_is_hidden()) yield folder.get_child(info.get_name());
}

function freeName(packed: Packed[], file: Gio.File): string {
  const name = file.get_basename()!;
  const dot = name.lastIndexOf('.');
  const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  const taken = new Set(packed.map(entry => entry.name));
  let candidate = `${FOLDER}/${name}`;
  for (let copy = 2; taken.has(candidate); copy++) candidate = `${FOLDER}/${stem} (${copy})${extension}`;
  return candidate;
}

function take(packed: Packed[], file: Gio.File): string {
  const known = packed.find(entry => entry.file?.equal(file));
  if (known) return known.name;
  const name = freeName(packed, file);
  packed.push({ name, file });
  return name;
}

/** Writes a theme to a file to share, with the wallpapers of one's own it uses inside. */
export async function exportTheme(theme: Theme, target: Gio.File): Promise<void> {
  const settings: Values = JSON.parse(JSON.stringify(theme.settings));
  const packed: Packed[] = [];
  for (const [schema, key, kind] of FILES) {
    const value = settings[schema]?.[key];
    if (typeof value !== 'string' || !value) continue;
    const file = fileOf(value, kind);
    if (!file.query_exists(null) || sharedFolders().some(folder => file.has_prefix(folder))) continue;
    if (typeOf(file) === Gio.FileType.DIRECTORY) {
      const before = packed.length;
      for (const inside of visibleFiles(file)) take(packed, inside);
      if (packed.length > before) settings[schema][key] = FOLDER;
    } else {
      settings[schema][key] = take(packed, file);
    }
  }
  await writeTar(target, [{ name: THEME_FILE, data: encoder.encode(JSON.stringify({ name: theme.name, settings }, null, 2)) }, ...packed]);
}

function placed(name: string, staging: Gio.File): Gio.File | null {
  const path = name.replace(/^\.\//, '');
  if (path === THEME_FILE) return staging.get_child(THEME_FILE);
  const [folder, file, ...rest] = path.split('/');
  if (folder !== FOLDER || rest.length || !file || file.startsWith('.')) return null;
  const files = staging.get_child(FOLDER);
  if (!files.query_exists(null)) files.make_directory(null);
  return files.get_child(file);
}

function readable(staging: Gio.File): { name: string; settings: Values } {
  const { name, settings } = JSON.parse(decoder.decode(staging.get_child(THEME_FILE).load_contents(null)[1])) as { name?: unknown; settings?: unknown };
  if (typeof name !== 'string' || !name.trim() || name.length > NAME_LENGTH || typeof settings !== 'object' || !settings) throw new Unreadable('The theme has no name or settings');
  for (const [schema, values] of Object.entries(settings as Values)) {
    if (!(schema in LOOK)) continue;
    const keys = settingsOf(schema).settings_schema;
    for (const [key, value] of Object.entries(values)) {
      if (!LOOK[schema].includes(key) || !keys.has_key(key)) continue;
      const type = keys.get_key(key).get_value_type().dup_string();
      if (!keys.get_key(key).range_check(new GLib.Variant(type, value))) throw new Unreadable(`The theme's ${key} is out of range`);
    }
  }
  return { name: name.trim(), settings: settings as Values };
}

function freeFolder(parent: Gio.File, name: string): Gio.File {
  const base = name.replace(/\//g, '-').trim().replace(/^\.+/, '') || FOLDER;
  let folder = parent.get_child(base);
  for (let copy = 2; folder.query_exists(null); copy++) folder = parent.get_child(`${base} (${copy})`);
  return folder;
}

function settleWallpapers(staging: Gio.File, name: string, settings: Values): void {
  const files = staging.get_child(FOLDER);
  if (!files.query_exists(null)) return;
  const root = wallpaperFolder();
  if (!root.query_exists(null)) root.make_directory_with_parents(null);
  const folder = freeFolder(root, name);
  folder.make_directory(null);
  for (const file of visibleFiles(files)) file.move(folder.get_child(file.get_basename()!), Gio.FileCopyFlags.NONE, null, null);
  files.delete(null);
  for (const [schema, key, kind] of FILES) {
    const value = settings[schema]?.[key];
    if (value === FOLDER) settings[schema][key] = stored(folder, kind);
    else if (typeof value === 'string' && value.startsWith(`${FOLDER}/`)) settings[schema][key] = stored(folder.get_child(value.slice(FOLDER.length + 1)), kind);
  }
}

function remove(folder: Gio.File): void {
  if (!folder.query_exists(null)) return;
  const children = folder.enumerate_children('standard::name,standard::type', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
  for (let info = children.next_file(null); info; info = children.next_file(null)) {
    const child = folder.get_child(info.get_name());
    if (info.get_file_type() === Gio.FileType.DIRECTORY) remove(child);
    else child.delete(null);
  }
  folder.delete(null);
}

/** Adds a shared theme to one's own, its wallpapers joining one's own as a folder of their own. */
export async function installTheme(archive: Gio.File): Promise<Theme> {
  GLib.mkdir_with_parents(userFolder(), 0o755);
  const staging = Gio.File.new_for_path(GLib.build_filenamev([userFolder(), `.staging-${GLib.uuid_string_random()}`]));
  staging.make_directory(null);
  try {
    await readTar(archive, name => placed(name, staging));
    const { name, settings } = readable(staging);
    settleWallpapers(staging, name, settings);
    const theme: Theme = { id: freeId(name, allThemes()), name, user: true, settings };
    writeTheme(GLib.build_filenamev([userFolder(), theme.id]), name, settings);
    return theme;
  } finally {
    remove(staging);
  }
}
