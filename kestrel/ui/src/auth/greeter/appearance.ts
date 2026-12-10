import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { seedFromSamples, type Rgb } from '../../appearance/color.js';
import { followCorners } from '../../appearance/corners.js';
import { buildPalette } from '../../appearance/palette.js';
import { AccentStylesheet } from '../../appearance/stylesheet.js';
import { getLoginManager } from '../../session/actions/loginManager.js';
import { stateFile } from './config.js';
import { applyDesktopDefaults } from './desktopDefaults.js';

const CENTER: [number, number] = [0.5, 0.5];
const STYLE_TIMEOUT = 2000;

interface Wallpaper {
  picture: Gio.File;
  details: Gio.File;
}

type Wallpapers = Record<'light' | 'dark', Wallpaper>;

function stored(folder: string[], name: string): Wallpaper {
  return { picture: stateFile(...folder, `${name}.jpg`), details: stateFile(...folder, `${name}.json`) };
}

function storedPair(...folder: string[]): Wallpapers | null {
  const light = stored(folder, 'wallpaper');
  if (!light.picture.query_exists(null)) return null;
  const dark = stored(folder, 'wallpaper-dark');
  return { light, dark: dark.picture.query_exists(null) ? dark : light };
}

function luftDefault(background: Gio.Settings, key: 'picture-uri' | 'picture-uri-dark'): Wallpaper {
  const picture = Gio.File.new_for_uri(background.get_default_value(key)!.unpack() as string);
  const details = picture.get_basename()!.replace(/\.[^.]+$/, '.json');
  return { picture, details: picture.get_parent()!.get_child(details) };
}

function focusOf(details: Gio.File): GLib.Variant {
  try {
    const { focus } = JSON.parse(new TextDecoder().decode(details.load_contents(null)[1]));
    return new GLib.Variant('(dd)', [Number(focus[0]), Number(focus[1])]);
  } catch {
    return new GLib.Variant('(dd)', CENTER);
  }
}

type LockStyle = [clock: string, clockColor: string, date: string, material: string, clockPlace: string, signInPlace: string, clockSize: number];
type LoginStyle = [style: string, secondsUntilChange: number, roundedCorners: boolean, lock: LockStyle];

const LOCK_KEYS = ['lock-screen-clock', 'lock-screen-clock-color', 'lock-screen-date', 'lock-screen-material', 'lock-screen-clock-place', 'lock-screen-sign-in-place'];
const SIZE_KEY = 'lock-screen-clock-size';

function currentStyle(uid: number): Promise<LoginStyle> {
  return new Promise(resolve => Gio.DBus.system.call(
    'com.lantharos.Greeter1', '/com/lantharos/Greeter1', 'com.lantharos.Greeter1', 'CurrentStyle',
    new GLib.Variant('(u)', [uid]), new GLib.VariantType('(sub(ssssssd))'), Gio.DBusCallFlags.NONE, STYLE_TIMEOUT, null,
    (connection, result) => {
      try {
        resolve(connection!.call_finish(result).deepUnpack<LoginStyle>());
      } catch (error) {
        console.warn(`The login screen style is unknown: ${error}`);
        resolve(['dark', 0, true, ['monument', '', 'above', 'frosted', 'top-center', 'bottom-center', 0.6]]);
      }
    }));
}

export class LoginAppearance {
  private readonly background = new Gio.Settings({ schema_id: 'org.gnome.desktop.background' });
  private readonly kestrel = new Gio.Settings({ schema_id: 'com.lantharos.kestrel' });
  private readonly interfaceSettings = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
  private readonly stylesheet = new AccentStylesheet('greeter-accent');
  private shownUid: number | null = null;
  private request = 0;
  private styleChange = 0;

  constructor() {
    applyDesktopDefaults();
    followCorners(this.kestrel);
    getLoginManager().connect('prepare-for-sleep', (_manager, aboutToSuspend) => {
      if (!aboutToSuspend) void this.showWallpaperOf(this.shownUid);
    });
  }

  async showWallpaperOf(uid: number | null): Promise<void> {
    const request = ++this.request;
    this.shownUid = uid;
    if (this.styleChange) GLib.source_remove(this.styleChange);
    this.styleChange = 0;
    const style = uid === null ? null : await currentStyle(uid);
    if (request !== this.request) return;
    const shared = storedPair('shared');
    const own = uid === null ? null : storedPair('users', `${uid}`);
    this.showWallpapers(shared ?? own ?? {
      light: luftDefault(this.background, 'picture-uri'),
      dark: luftDefault(this.background, 'picture-uri-dark'),
    });
    if (!style) {
      for (const key of ['rounded-window-corners', ...LOCK_KEYS, SIZE_KEY]) this.kestrel.reset(key);
      return;
    }
    const [name, secondsUntilChange, roundedCorners, lock] = style;
    this.showStyle(name, roundedCorners, lock);
    if (secondsUntilChange) this.styleChange = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, secondsUntilChange, () => {
      this.styleChange = 0;
      void this.showWallpaperOf(uid);
      return GLib.SOURCE_REMOVE;
    });
  }

  private showWallpapers({ light, dark }: Wallpapers): void {
    for (const [key, wallpaper] of [['wallpaper-focus', light], ['wallpaper-focus-dark', dark]] as const) {
      const focus = focusOf(wallpaper.details);
      if (!this.kestrel.get_value(key).equal(focus)) this.kestrel.set_value(key, focus);
    }
    const [lightUri, darkUri] = [light.picture.get_uri(), dark.picture.get_uri()];
    if (this.background.get_string('picture-uri') === lightUri && this.background.get_string('picture-uri-dark') === darkUri &&
      this.background.get_string('picture-options') === 'zoom') return;
    this.background.delay();
    this.background.set_string('picture-options', 'zoom');
    this.background.set_string('picture-uri', lightUri);
    this.background.set_string('picture-uri-dark', darkUri);
    this.background.apply();
  }

  private showStyle(style: string, roundedCorners: boolean, lock: LockStyle): void {
    const scheme = style === 'light' ? 'default' : 'prefer-dark';
    if (this.interfaceSettings.get_string('color-scheme') !== scheme) this.interfaceSettings.set_string('color-scheme', scheme);
    if (this.kestrel.get_boolean('rounded-window-corners') !== roundedCorners) this.kestrel.set_boolean('rounded-window-corners', roundedCorners);
    this.kestrel.delay();
    LOCK_KEYS.forEach((key, index) => {
      if (this.kestrel.get_string(key) !== lock[index]) this.kestrel.set_string(key, lock[index] as string);
    });
    if (this.kestrel.get_double(SIZE_KEY) !== lock[6]) this.kestrel.set_double(SIZE_KEY, lock[6]);
    this.kestrel.apply();
  }

  wallpaperSampled(samples: Rgb[]): void {
    const seed = seedFromSamples(samples);
    this.stylesheet.apply(seed, buildPalette(seed, false));
  }
}
