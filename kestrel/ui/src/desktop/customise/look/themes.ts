import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { apply, BACKGROUND, capture, matches, settingsOf, type Values } from './settings.js';

export interface Theme {
  id: string;
  name: string;
  user: boolean;
  settings: Values;
}

const THEME_FILE = 'theme.json';
const APPLIED = '.applied';
const FIRST = 'luft';
const decoder = new TextDecoder();
const encoder = new TextEncoder();

const userFolder = () => GLib.build_filenamev([GLib.get_user_data_dir(), 'luft', 'themes']);
const systemFolders = () => [...new Set(GLib.get_system_data_dirs().map(data => GLib.build_filenamev([data, 'luft', 'themes'])))];

function read(folder: string, id: string, user: boolean): Theme | null {
  if (id.startsWith('.')) return null;
  try {
    const [, contents] = GLib.file_get_contents(GLib.build_filenamev([folder, id, THEME_FILE]));
    const { name, settings } = JSON.parse(decoder.decode(contents)) as { name: string; settings?: Values };
    return { id, name, user, settings: settings ?? {} };
  } catch {
    return null;
  }
}

function inFolder(folder: string, user: boolean): Theme[] {
  const directory = Gio.File.new_for_path(folder);
  if (!directory.query_exists(null)) return [];
  const themes: Theme[] = [];
  const children = directory.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
  for (let info = children.next_file(null); info; info = children.next_file(null)) {
    const theme = read(folder, info.get_name(), user);
    if (theme) themes.push(theme);
  }
  return themes;
}

const byName = (a: Theme, b: Theme) => a.name.localeCompare(b.name);

/** Luft's themes first, then the ones people saved, as Settings lists them. */
export function allThemes(): Theme[] {
  const builtIn = new Map<string, Theme>();
  for (const theme of systemFolders().flatMap(folder => inFolder(folder, false))) if (!builtIn.has(theme.id)) builtIn.set(theme.id, theme);
  const sorted = [...builtIn.values()].sort((a, b) => Number(a.id !== FIRST) - Number(b.id !== FIRST) || byName(a, b));
  return [...sorted, ...inFolder(userFolder(), true).sort(byName)];
}

export function pictureOf(theme: Theme, dark: boolean): string {
  const key = dark ? 'picture-uri-dark' : 'picture-uri';
  return String(theme.settings[BACKGROUND]?.[key] ?? settingsOf(BACKGROUND).get_default_value(key)!.unpack());
}

export function appliedTheme(themes: Theme[]): Theme | null {
  return themes.find(theme => matches(theme.settings)) ?? null;
}

function markApplied(id: string | null): void {
  const marker = Gio.File.new_for_path(GLib.build_filenamev([userFolder(), APPLIED]));
  if (id === null) {
    if (marker.query_exists(null)) marker.delete(null);
    return;
  }
  GLib.mkdir_with_parents(userFolder(), 0o755);
  marker.replace_contents(encoder.encode(id), null, false, Gio.FileCreateFlags.NONE, null);
}

export function readApplied(): string | null {
  try {
    const [, contents] = GLib.file_get_contents(GLib.build_filenamev([userFolder(), APPLIED]));
    return decoder.decode(contents).trim() || null;
  } catch {
    return null;
  }
}

export function restoreApplied(id: string | null): void {
  if (readApplied() !== id) markApplied(id);
}

export function applyTheme(theme: Theme): void {
  apply(theme.settings);
  markApplied(theme.id);
}

function freeId(name: string, themes: Theme[]): string {
  const slug = GLib.str_to_ascii(name, null).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join('-') || 'theme';
  const taken = new Set(themes.map(theme => theme.id));
  let id = slug;
  for (let copy = 2; taken.has(id); copy++) id = `${slug}-${copy}`;
  return id;
}

/** Keeps how everything looks now as a theme of its own, the way Settings saves one. */
export function saveTheme(name: string): Theme {
  const theme: Theme = { id: freeId(name, allThemes()), name, user: true, settings: capture() };
  const folder = GLib.build_filenamev([userFolder(), theme.id]);
  GLib.mkdir_with_parents(folder, 0o755);
  Gio.File.new_for_path(GLib.build_filenamev([folder, THEME_FILE]))
    .replace_contents(encoder.encode(JSON.stringify({ name, settings: theme.settings }, null, 2)), null, false, Gio.FileCreateFlags.NONE, null);
  markApplied(theme.id);
  return theme;
}
