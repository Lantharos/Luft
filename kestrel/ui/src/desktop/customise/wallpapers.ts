import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { createThumbnail, type Thumbnail, type ThumbnailBounds } from '../../shared/display/thumbnail.js';
import { isDark } from '../../shared/display/scheme.js';
import { t } from '../../shared/i18n/index.js';
import { BACKGROUND, batch, KESTREL, settingsOf } from './look/settings.js';

const LUFT_FOLDER = '/usr/share/backgrounds/luft';
const STILLS = /\.(jpe?g|png|webp|avif|jxl|heic)$/i;
const decoder = new TextDecoder();
const baked = new Map<string, Promise<Thumbnail | null>>();

interface Collection {
  name: string;
  folder: Gio.File;
}

export function collections(): Collection[] {
  const luft = Gio.File.new_for_path(LUFT_FOLDER);
  const own = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_PICTURES) ?? GLib.get_home_dir(), 'Wallpapers']));
  const found = [...childrenOf(luft)].filter(child => child.query_file_type(Gio.FileQueryInfoFlags.NONE, null) === Gio.FileType.DIRECTORY)
    .map(folder => ({ name: folder.get_basename()!, folder }))
    .sort((a, b) => Number(b.name === 'Luft') - Number(a.name === 'Luft') || a.name.localeCompare(b.name));
  return own.query_exists(null) ? [...found, { name: t('customise-wallpaper-yours'), folder: own }] : found;
}

function* childrenOf(folder: Gio.File): Generator<Gio.File> {
  if (!folder.query_exists(null)) return;
  const children = folder.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
  for (let info = children.next_file(null); info; info = children.next_file(null)) yield folder.get_child(info.get_name());
}

export const stillsIn = (folder: Gio.File) => [...childrenOf(folder)].filter(file => STILLS.test(file.get_basename()!)).sort((a, b) => a.get_basename()!.localeCompare(b.get_basename()!));

export function thumbnailOf(file: Gio.File, bounds: ThumbnailBounds): Promise<Thumbnail | null> {
  const key = `${bounds.width}x${bounds.height}@${bounds.radius} ${file.get_uri()}`;
  let thumbnail = baked.get(key);
  if (!thumbnail) {
    thumbnail = createThumbnail(file, bounds);
    baked.set(key, thumbnail);
  }
  return thumbnail;
}

function focusOf(file: Gio.File): [number, number] | null {
  const path = file.get_path()!.replace(/\.[^.]+$/, '.json');
  try {
    const [, contents] = GLib.file_get_contents(path);
    return (JSON.parse(decoder.decode(contents)) as { focus?: [number, number] }).focus ?? null;
  } catch {
    return null;
  }
}

/** The collection a wallpaper comes from, or Luft's own when it's from somewhere else. */
export function collectionOf(file: Gio.File): Gio.File {
  const all = collections();
  return (all.find(({ folder }) => file.has_prefix(folder)) ?? all[0]).folder;
}

export function currentWallpaper(): string {
  return settingsOf(BACKGROUND).get_string(isDark() ? 'picture-uri-dark' : 'picture-uri');
}

export type Slot = 'both' | 'light' | 'dark';

const SLOT_KEYS: Record<Exclude<Slot, 'both'>, { picture: string; live: string; focus: string }> = {
  light: { picture: 'picture-uri', live: 'live-wallpaper', focus: 'wallpaper-focus' },
  dark: { picture: 'picture-uri-dark', live: 'live-wallpaper-dark', focus: 'wallpaper-focus-dark' },
};

export function setWallpaper(file: Gio.File, slot: Slot = 'both'): void {
  const focus = focusOf(file);
  const slots = slot === 'both' ? [SLOT_KEYS.light, SLOT_KEYS.dark] : [SLOT_KEYS[slot]];
  batch(KESTREL, kestrel => {
    for (const key of [...slots.map(({ live }) => live), 'wallpaper-shuffle']) kestrel.set_string(key, '');
  });
  batch(BACKGROUND, background => {
    for (const { picture } of slots) background.set_string(picture, file.get_uri());
  });
  batch(KESTREL, kestrel => {
    for (const { focus: key } of slots) {
      if (focus) kestrel.set_value(key, new GLib.Variant('(dd)', focus));
      else kestrel.reset(key);
    }
  });
}
