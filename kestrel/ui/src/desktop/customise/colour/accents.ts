import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import { accentColor, fromHex, seedFromColor, toHex } from '../../../appearance/color.js';
import { pressable } from '../../../shared/motion/motion.js';
import { t } from '../../../shared/i18n/index.js';
import { KESTREL, settingsOf } from '../look/settings.js';
import { HueSlider } from './hueSlider.js';

const CUSTOM_CHROMA = 0.15;
const FIRST_HUE = 250;
const WEDGES = 12;
const HEX = /^#[0-9a-f]{6}$/i;

class HueWheel extends St.DrawingArea {
  static {
    GObject.registerClass(this);
  }

  vfunc_repaint(): void {
    const cr = this.get_context();
    const [width] = this.get_surface_size();
    const radius = width / 2;
    for (let wedge = 0; wedge < WEDGES; wedge++) {
      const [red, green, blue] = accentColor({ hue: wedge * 360 / WEDGES, chroma: CUSTOM_CHROMA });
      cr.moveTo(radius, radius);
      cr.arc(radius, radius, radius, (wedge - 0.5) * 2 * Math.PI / WEDGES, (wedge + 0.5) * 2 * Math.PI / WEDGES);
      cr.closePath();
      cr.setSourceRGB(red / 255, green / 255, blue / 255);
      cr.fill();
    }
    cr.$dispose();
  }
}

export function swatch(child: Clutter.Actor, name: string, chosen: () => void): St.Button {
  const button = new St.Button({ style_class: 'kestrel-customise-swatch', child, can_focus: true, accessible_name: name, y_align: Clutter.ActorAlign.CENTER });
  pressable(button);
  button.connect('clicked', chosen);
  return button;
}

export const fill = (color: string) => new St.Widget({ style_class: 'kestrel-customise-swatch-fill', style: `background-color: ${color};` });

/** The accent: one of the wallpaper's colours, white, or any hue picked along a strip. */
export class AccentChoices {
  readonly actor = new St.BoxLayout({ style_class: 'kestrel-customise-colour-group', orientation: Clutter.Orientation.VERTICAL });
  private readonly row = new St.BoxLayout({ style_class: 'kestrel-customise-swatches' });
  private readonly white = swatch(fill('#ffffff'), t('customise-accent-white'), () => this.settings.set_string('accent', 'white'));
  private readonly custom = swatch(new HueWheel({ style_class: 'kestrel-customise-swatch-fill' }), t('customise-accent-custom'), () => this.chooseCustom());
  private readonly hues = new HueSlider(CUSTOM_CHROMA, hue => this.pickHue(hue), t('customise-hue'));
  private readonly settings = settingsOf(KESTREL);
  private wallpaper: [string, St.Button][] = [];
  private shownColors = '';
  private pendingHue = 0;
  private writeId = 0;

  constructor(private readonly wallpaperColors: () => string[], private readonly accent: () => string) {
    this.row.add_child(this.white);
    this.row.add_child(this.custom);
    this.actor.add_child(this.row);
    this.actor.add_child(this.hues);
    this.actor.connect('destroy', () => this.writeId && GLib.source_remove(this.writeId));
  }

  sync(): void {
    this.listWallpaperColors();
    const accent = this.settings.get_string('accent');
    const color = this.settings.get_string('accent-color').toLowerCase();
    const fromWallpaper = accent === 'custom' ? this.wallpaper.findIndex(([shown], index) => index > 0 && shown === color) : -1;
    const chosen = accent === 'wallpaper' ? this.wallpaper[0]?.[1] ?? this.white
      : accent === 'white' ? this.white
        : fromWallpaper >= 0 ? this.wallpaper[fromWallpaper][1] : this.custom;
    for (const button of [...this.wallpaper.map(([, button]) => button), this.white, this.custom]) button.checked = button === chosen;
    this.hues.visible = chosen === this.custom;
    if (HEX.test(color)) this.hues.showHue(seedFromColor(fromHex(color)).hue);
  }

  private listWallpaperColors(): void {
    const colors = this.wallpaperColors();
    if (colors.join() === this.shownColors) return;
    this.shownColors = colors.join();
    for (const [, button] of this.wallpaper) button.destroy();
    this.wallpaper = colors.map((color, index) => [color, swatch(fill(color), t(index ? 'customise-accent-wallpaper-other' : 'customise-accent-wallpaper'),
      () => this.chooseWallpaper(index, color))]);
    this.wallpaper.forEach(([, button], index) => this.row.insert_child_at_index(button, index));
  }

  private chooseWallpaper(index: number, color: string): void {
    if (index) this.settings.set_string('accent-color', color);
    this.settings.set_string('accent', index ? 'custom' : 'wallpaper');
  }

  private chooseCustom(): void {
    const color = this.settings.get_string('accent-color').toLowerCase();
    if (!HEX.test(color) || this.wallpaper.some(([shown]) => shown === color)) {
      const current = seedFromColor(fromHex(this.accent()));
      this.settings.set_string('accent-color', toHex(accentColor({ hue: current.chroma > 0.02 ? current.hue : FIRST_HUE, chroma: CUSTOM_CHROMA })));
    }
    this.settings.set_string('accent', 'custom');
  }

  private pickHue(hue: number): void {
    this.pendingHue = hue;
    this.writeId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
      this.writeId = 0;
      this.settings.set_string('accent-color', toHex(accentColor({ hue: this.pendingHue, chroma: CUSTOM_CHROMA })));
      this.settings.set_string('accent', 'custom');
      return GLib.SOURCE_REMOVE;
    });
  }
}
