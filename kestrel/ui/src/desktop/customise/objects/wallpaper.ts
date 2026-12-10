import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { choice, Picture } from '../../../auth/lockScreen/editor/pages/tiles.js';
import type { Monitor } from '../../../core/stage/layout.js';
import { isDark } from '../../../shared/display/scheme.js';
import { t } from '../../../shared/i18n/index.js';
import { scaleFactor } from '../../widgets/core/sizes.js';
import { BACKGROUND, KESTREL, settingsOf } from '../look/settings.js';
import { Choices, column, iconButton, line, SCREEN, shape } from '../pictures.js';
import type { Editable, Gesture, Options, Outline } from '../selection/selection.js';
import type { Area } from '../toolbar.js';
import { collectionOf, currentWallpaper, setWallpaper, stillsIn, thumbnailOf } from '../wallpapers.js';

const TILE = { width: 96, height: 60, radius: 10, cover: true };
const INSET = 14;
const ANCHOR = 8;
const STEP = 0.002;

type Fit = 'zoom' | 'scaled' | 'centered' | 'wallpaper';

const { width: W, height: H } = SCREEN;
const FITS: [Fit, () => St.Widget[], string][] = [
  ['zoom', () => [shape('kestrel-customise-mini-picture', 0, 0, W, H)], 'customise-wallpaper-fill'],
  ['scaled', () => [shape('kestrel-customise-mini-picture', 12, 0, W - 24, H)], 'customise-wallpaper-fit'],
  ['centered', () => [shape('kestrel-customise-mini-picture', 22, 12, W - 44, H - 24)], 'customise-wallpaper-center'],
  ['wallpaper', () => [0, 1].flatMap(row => [0, 1, 2].map(col => shape('kestrel-customise-mini-picture', 2 + col * 23, 2 + row * 22, 22, 20))), 'customise-wallpaper-tile'],
];

function fitPicture(drawn: St.Widget[]): St.Widget {
  const screen = new St.Widget({ style_class: 'kestrel-customise-mini-screen', width: W, height: H, layout_manager: new Clutter.FixedLayout(), clip_to_allocation: true });
  for (const child of drawn) screen.add_child(child);
  return screen;
}

const focusKey = () => isDark() ? 'wallpaper-focus-dark' : 'wallpaper-focus';

/**
 * The wallpaper, which is everything not covered by something else: dragged to show another part of it, scrolled to
 * fill the screen or fit on it, and swapped from its options.
 */
export class WallpaperEditable implements Editable {
  readonly cursor = Clutter.CursorType.POINTER;
  private readonly background = settingsOf(BACKGROUND);
  private readonly kestrel = settingsOf(KESTREL);

  constructor(private readonly monitor: Monitor, private readonly choosePicture: () => void, private readonly iconsShown: { on: boolean; toggle(): void }) {}

  outlines(): Outline[] {
    const inset = INSET * scaleFactor();
    const { x, y, width, height } = this.monitor;
    return [{ area: { x: x + inset, y: y + inset, width: width - 2 * inset, height: height - 2 * inset }, radius: 22 }];
  }

  hit(x: number, y: number): boolean {
    const { x: left, y: top, width, height } = this.monitor;
    return x >= left && x < left + width && y >= top && y < top + height;
  }

  anchor(x: number, y: number): Area {
    const size = ANCHOR * scaleFactor();
    return { x: x - size / 2, y: y - size / 2, width: size, height: size };
  }

  grab(fromX: number, fromY: number): Gesture {
    const [startX, startY] = this.kestrel.get_value(focusKey()).deepUnpack() as [number, number];
    const { width, height } = this.monitor;
    let focus: [number, number] = [startX, startY];
    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    return {
      follow: (x, y) => {
        const next: [number, number] = [clamp(startX - (x - fromX) / width), clamp(startY - (y - fromY) / height)];
        if (Math.abs(next[0] - focus[0]) < STEP && Math.abs(next[1] - focus[1]) < STEP) return;
        focus = next;
        this.kestrel.set_value(focusKey(), new GLib.Variant('(dd)', focus));
      },
      end: () => {
        const chosen = this.kestrel.get_value('wallpaper-focus-chosen').deepUnpack() as Record<string, [number, number]>;
        this.kestrel.set_value('wallpaper-focus-chosen', new GLib.Variant('a{s(dd)}', { ...chosen, [currentWallpaper()]: focus }));
      },
    };
  }

  scroll(step: 1 | -1): void {
    this.background.set_string('picture-options', step > 0 ? 'zoom' : 'scaled');
  }

  options(): Options {
    const strip = new St.ScrollView({ style_class: 'kestrel-customise-strip', hscrollbar_policy: St.PolicyType.EXTERNAL, vscrollbar_policy: St.PolicyType.NEVER });
    const row = new St.BoxLayout({ style_class: 'kestrel-customise-strip-row' });
    strip.set_child(row);
    const tiles = new Map<string, St.Button>();
    const current = Gio.File.new_for_uri(currentWallpaper());
    for (const file of stillsIn(collectionOf(current))) {
      const picture = new Picture(TILE);
      const tile = choice(picture.actor);
      tile.accessible_name = file.get_basename()!.replace(/\.[^.]+$/, '');
      tile.connect('clicked', () => setWallpaper(file));
      tiles.set(file.get_uri(), tile);
      row.add_child(tile);
      void thumbnailOf(file, TILE).then(thumbnail => thumbnail && picture.show(thumbnail));
    }
    const fits = new Choices<Fit>(FITS.map(([fit, drawn, name]) => [fit, fitPicture(drawn()), t(name)]), fit => this.background.set_string('picture-options', fit));
    const icons = iconButton('user-desktop-symbolic', t('customise-desktop-icons'), () => this.iconsShown.toggle());
    icons.add_style_class_name('kestrel-customise-toggle');
    const sync = () => {
      const uri = currentWallpaper();
      for (const [shown, tile] of tiles) tile.checked = shown === uri;
      fits.sync(this.background.get_string('picture-options') as Fit);
      icons.checked = this.iconsShown.on;
    };
    sync();
    return { actor: column(strip, line(fits.actor, iconButton('document-open-symbolic', t('customise-wallpaper-file'), this.choosePicture), icons)), sync };
  }
}
