import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { Picture, Segments, choice } from '../../auth/lockScreen/editor/pages/tiles.js';
import { createThumbnail, type Thumbnail, type ThumbnailBounds } from '../../shared/display/thumbnail.js';
import { isDark } from '../../shared/display/scheme.js';
import { t } from '../../shared/i18n/index.js';
import { BACKGROUND, batch, KESTREL, settingsOf } from './look/settings.js';

const LUFT_FOLDER = '/usr/share/backgrounds/luft';
const STILLS = /\.(jpe?g|png|webp|avif|jxl|heic)$/i;
const TILE: ThumbnailBounds = { width: 120, height: 75, radius: 10, cover: true };
const decoder = new TextDecoder();
const baked = new Map<string, Promise<Thumbnail | null>>();

interface Collection {
  name: string;
  folder: Gio.File;
}

function collections(): Collection[] {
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

const stillsIn = (folder: Gio.File) => [...childrenOf(folder)].filter(file => STILLS.test(file.get_basename()!)).sort((a, b) => a.get_basename()!.localeCompare(b.get_basename()!));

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

export function currentWallpaper(): string {
  return settingsOf(BACKGROUND).get_string(isDark() ? 'picture-uri-dark' : 'picture-uri');
}

export function setWallpaper(file: Gio.File): void {
  const focus = focusOf(file);
  batch(KESTREL, kestrel => {
    for (const key of ['live-wallpaper', 'live-wallpaper-dark', 'wallpaper-shuffle']) kestrel.set_string(key, '');
    for (const key of ['wallpaper-focus', 'wallpaper-focus-dark']) {
      if (focus) kestrel.set_value(key, new GLib.Variant('(dd)', focus));
      else kestrel.reset(key);
    }
  });
  batch(BACKGROUND, background => {
    background.set_string('picture-uri', file.get_uri());
    background.set_string('picture-uri-dark', file.get_uri());
  });
}

/** The wallpapers to pick from, a collection at a time in a strip, and a way to choose any picture. */
export class WallpaperChoices {
  readonly strip = new St.ScrollView({ style_class: 'kestrel-customise-strip', hscrollbar_policy: St.PolicyType.EXTERNAL, vscrollbar_policy: St.PolicyType.NEVER });
  readonly tools: Clutter.Actor[];
  private readonly row = new St.BoxLayout({ style_class: 'kestrel-customise-strip-row' });
  private readonly collections = collections();
  private readonly tabs: Segments<string>;
  private readonly tiles = new Map<string, St.Button>();

  constructor(choose: () => void) {
    this.strip.set_child(this.row);
    const current = Gio.File.new_for_uri(currentWallpaper());
    const shown = this.collections.find(({ folder }) => current.has_prefix(folder)) ?? this.collections[0];
    this.tabs = new Segments(this.collections.map(({ name }) => ({ value: name, label: name })), name => this.show(name));
    this.tabs.actor.y_align = Clutter.ActorAlign.CENTER;
    const file = choice(new St.Label({ text: t('customise-wallpaper-file') }), 'kestrel-lock-segment kestrel-lock-action');
    file.y_align = Clutter.ActorAlign.CENTER;
    file.connect('clicked', choose);
    this.tools = [this.tabs.actor, file];
    if (shown) this.show(shown.name);
  }

  private show(name: string): void {
    this.tabs.sync(name);
    this.row.destroy_all_children();
    this.tiles.clear();
    const { folder } = this.collections.find(collection => collection.name === name)!;
    for (const file of stillsIn(folder)) {
      const picture = new Picture(TILE);
      const tile = choice(picture.actor);
      tile.accessible_name = file.get_basename()!.replace(/\.[^.]+$/, '');
      tile.connect('clicked', () => setWallpaper(file));
      this.tiles.set(file.get_uri(), tile);
      this.row.add_child(tile);
      void thumbnailOf(file, TILE).then(thumbnail => thumbnail && picture.show(thumbnail));
    }
    this.sync();
  }

  sync(): void {
    const current = currentWallpaper();
    for (const [uri, tile] of this.tiles) tile.checked = uri === current;
  }
}
