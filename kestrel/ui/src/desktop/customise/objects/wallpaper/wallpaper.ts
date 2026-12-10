import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { choice, Picture } from '../../../../auth/lockScreen/editor/pages/tiles.js';
import type { Monitor } from '../../../../core/stage/layout.js';
import { isDark } from '../../../../shared/display/scheme.js';
import { t } from '../../../../shared/i18n/index.js';
import { BACKGROUND, KESTREL, settingsOf } from '../../look/settings.js';
import { Choices, column, footer, iconButton, SCREEN, shape, SMALL } from '../../pictures.js';
import type { Editable, Gesture, Options, Outline, Shown } from '../../selection/selection.js';
import type { Area } from '../../toolbar.js';
import { collectionOf, setWallpaper, shownWallpaper, thumbnailOf, wallpapersIn } from '../../wallpapers.js';
import { shuffleToggle } from './shuffle.js';

const SHOWN = 3;
const STEP = 0.002;

type Fit = 'zoom' | 'scaled' | 'centered' | 'stretched' | 'wallpaper' | 'spanned';

const { width: W, height: H } = SMALL;
const FITS: [Fit, () => St.Widget[], string][] = [
  ['zoom', () => [shape('kestrel-customise-mini-picture', 0, 0, W, H)], 'customise-wallpaper-fill'],
  ['scaled', () => [shape('kestrel-customise-mini-picture', 8, 0, W - 16, H)], 'customise-wallpaper-fit'],
  ['centered', () => [shape('kestrel-customise-mini-picture', 14, 8, W - 28, H - 16)], 'customise-wallpaper-center'],
  ['stretched', () => [shape('kestrel-customise-mini-picture', 0, 0, W, H), shape('kestrel-customise-mini-icon kestrel-customise-mini-oval', 6, H / 2 - 4, W - 12, 8)], 'customise-wallpaper-stretch'],
  ['wallpaper', () => [0, 1].flatMap(row => [0, 1, 2].map(col => shape('kestrel-customise-mini-picture', 1 + col * 16, 1 + row * 15, 14, 13))), 'customise-wallpaper-tile'],
  ['spanned', () => [shape('kestrel-customise-mini-picture', 0, 5, W / 2 - 1, H - 10), shape('kestrel-customise-mini-picture', W / 2 + 1, 5, W / 2 - 1, H - 10)], 'customise-wallpaper-span'],
];

function fitPicture(drawn: St.Widget[]): St.Widget {
  const screen = new St.Widget({ style_class: 'kestrel-customise-mini-screen', width: W, height: H, layout_manager: new Clutter.FixedLayout(), clip_to_allocation: true });
  for (const child of drawn) screen.add_child(child);
  return screen;
}

const focusKey = () => isDark() ? 'wallpaper-focus-dark' : 'wallpaper-focus';

export interface WallpaperHost {
  readonly button: St.Button;
  buttonArea(): Area;
  choosePicture(): void;
  library(): void;
  readonly icons: { readonly on: boolean; toggle(): void };
}

/**
 * The wallpaper, which is everything not covered by something else: dragged to show another part of it and scrolled
 * to fill the screen or fit on it. Its options open from the picture of it in the corner.
 */
export class WallpaperEditable implements Editable {
  readonly cursor = Clutter.CursorType.INHERIT;
  private readonly background = settingsOf(BACKGROUND);
  private readonly kestrel = settingsOf(KESTREL);

  constructor(private readonly monitor: Monitor, private readonly host: WallpaperHost) {}

  outlines(): Outline[] {
    return [];
  }

  hit(x: number, y: number): boolean {
    const { x: left, y: top, width, height } = this.monitor;
    return x >= left && x < left + width && y >= top && y < top + height;
  }

  anchor(): Area {
    return this.host.buttonArea();
  }

  show(shown: Shown): void {
    this.host.button.checked = shown === 'selected';
  }

  click(): void {}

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
        this.kestrel.set_value('wallpaper-focus-chosen', new GLib.Variant('a{s(dd)}', { ...chosen, [shownWallpaper()]: focus }));
      },
    };
  }

  scroll(step: 1 | -1): void {
    this.background.set_string('picture-options', step > 0 ? 'zoom' : 'scaled');
  }

  options(): Options {
    const row = new St.BoxLayout({ style_class: 'kestrel-customise-choices' });
    const tiles = new Map<string, St.Button>();
    const shown = Gio.File.new_for_uri(shownWallpaper());
    const others = wallpapersIn(collectionOf(shown)).filter(file => !file.equal(shown));
    for (const file of [shown, ...others].slice(0, SHOWN)) {
      const picture = new Picture(SCREEN);
      const tile = choice(picture.actor);
      tile.accessible_name = file.get_basename()!.replace(/\.[^.]+$/, '');
      tile.connect('clicked', () => setWallpaper(file));
      tiles.set(file.get_uri(), tile);
      row.add_child(tile);
      void thumbnailOf(file, SCREEN).then(thumbnail => thumbnail && picture.show(thumbnail));
    }
    const morePicture = new Picture(SCREEN).actor;
    morePicture.layout_manager = new Clutter.BinLayout();
    morePicture.add_child(new St.Label({ style_class: 'kestrel-customise-more-label', text: t('customise-more'), x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER }));
    const more = choice(morePicture);
    more.accessible_name = t('customise-more');
    more.connect('clicked', () => this.host.library());
    row.add_child(more);
    const fits = new Choices<Fit>(FITS.map(([fit, drawn, name]) => [fit, fitPicture(drawn()), t(name)]), fit => this.background.set_string('picture-options', fit));
    const icons = iconButton('user-desktop-symbolic', t('customise-desktop-icons'), () => this.host.icons.toggle());
    icons.add_style_class_name('kestrel-customise-toggle');
    const shuffle = shuffleToggle();
    const sync = () => {
      const uri = shownWallpaper();
      for (const [shown, tile] of tiles) tile.checked = shown === uri;
      fits.sync(this.background.get_string('picture-options') as Fit);
      icons.checked = this.host.icons.on;
      shuffle.sync();
    };
    sync();
    const file = iconButton('document-open-symbolic', t('customise-wallpaper-file'), () => this.host.choosePicture());
    return { actor: column(row, fits.actor, footer(file, icons, shuffle.actor)), sync };
  }
}
