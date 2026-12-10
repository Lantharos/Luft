import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import { namedChoice, Picture } from '../../../auth/lockScreen/editor/pages/tiles.js';
import type { Colors } from '../../../appearance/palette.js';
import { t } from '../../../shared/i18n/index.js';
import { BACKGROUND, INTERFACE, KESTREL, settingsOf } from '../look/settings.js';
import { thumbnailOf } from '../wallpapers.js';

export type Style = 'light' | 'dark' | 'black' | 'auto';
export type StyleColors = Record<Exclude<Style, 'auto'>, Colors>;

const TILE = { width: 96, height: 60, radius: 10, cover: true };
const WINDOW = { width: 50, height: 34 };
const NAMES: Record<Style, string> = { light: 'customise-light', dark: 'customise-dark', black: 'customise-pure-black', auto: 'customise-auto' };
const WINDOWS: Record<Style, [Exclude<Style, 'auto'>, number, number][]> = {
  light: [['light', 23, 13]],
  dark: [['dark', 23, 13]],
  black: [['black', 23, 13]],
  auto: [['light', 12, 8], ['dark', 34, 18]],
};

export function styleOf(): Style {
  const kestrel = settingsOf(KESTREL);
  if (kestrel.get_string('dark-schedule') !== 'off') return 'auto';
  if (settingsOf(INTERFACE).get_string('color-scheme') !== 'prefer-dark') return 'light';
  return kestrel.get_boolean('pure-black') ? 'black' : 'dark';
}

export function chooseStyle(style: Style): void {
  const kestrel = settingsOf(KESTREL);
  if (style === 'auto') {
    if (kestrel.get_string('dark-schedule') === 'off') kestrel.set_string('dark-schedule', 'sunset');
    return;
  }
  kestrel.set_string('dark-schedule', 'off');
  if (style !== 'light') kestrel.set_boolean('pure-black', style === 'black');
  settingsOf(INTERFACE).set_string('color-scheme', style === 'light' ? 'default' : 'prefer-dark');
}

class MiniWindow {
  readonly actor = new St.Widget({ style_class: 'kestrel-customise-mini-window', width: WINDOW.width, height: WINDOW.height });
  private readonly title = new St.Widget({ style_class: 'kestrel-customise-mini-title', x: 6, y: 7, width: 22, height: 3 });
  private readonly line = new St.Widget({ style_class: 'kestrel-customise-mini-title', x: 6, y: 13, width: 32, height: 3 });
  private readonly button = new St.Widget({ style_class: 'kestrel-customise-mini-button', x: 6, y: 23, width: 16, height: 6 });

  constructor(x: number, y: number) {
    this.actor.set_position(x, y);
    this.actor.layout_manager = new Clutter.FixedLayout();
    for (const part of [this.title, this.line, this.button]) this.actor.add_child(part);
  }

  paint(colors: Colors): void {
    this.actor.style = `background-color: ${colors.surfaceContainer};`;
    this.title.style = this.line.style = `background-color: ${colors.onSurfaceVariant};`;
    this.button.style = `background-color: ${colors.primary};`;
  }
}

/** A style shown as a small screen with its wallpaper and a window drawn in its colours. */
export class StyleTile {
  readonly button: St.Button;
  private readonly windows: [Exclude<Style, 'auto'>, MiniWindow][];

  constructor(readonly style: Style) {
    const picture = new Picture(TILE);
    picture.actor.layout_manager = new Clutter.FixedLayout();
    picture.actor.clip_to_allocation = true;
    this.windows = WINDOWS[style].map(([painted, x, y]) => [painted, new MiniWindow(x, y)]);
    for (const [, window] of this.windows) picture.actor.add_child(window.actor);
    const uri = settingsOf(BACKGROUND).get_string(style === 'light' || style === 'auto' ? 'picture-uri' : 'picture-uri-dark');
    if (uri) void thumbnailOf(Gio.File.new_for_uri(uri), TILE).then(thumbnail => thumbnail && picture.show(thumbnail));
    this.button = namedChoice(picture.actor, t(NAMES[style]));
    this.button.accessible_name = t(NAMES[style]);
    this.button.connect('clicked', () => chooseStyle(style));
  }

  paint(colors: StyleColors): void {
    for (const [painted, window] of this.windows) window.paint(colors[painted]);
  }
}
