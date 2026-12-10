import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import type { Bakery } from '../../../auth/lockScreen/editor/pages/bakery.js';
import { namedChoice, Picture } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { materialFrost } from '../../../auth/lockScreen/look/materials.js';
import { isDark } from '../../../shared/display/scheme.js';
import { t } from '../../../shared/i18n/index.js';
import { Slider } from '../../../shared/widgets/slider.js';
import { GLASS, settingsOf } from '../look/settings.js';
import { SCREEN } from '../pictures.js';
import type { Options } from '../selection/selection.js';
import { currentWallpaper } from '../wallpapers.js';

export type GlassKey = 'taskbar' | 'surfaces' | 'windows' | 'see-through' | 'widgets';
type Style = 'luca' | 'maris' | 'niko' | 'rina';

const STYLES: Style[] = ['luca', 'maris', 'niko', 'rina'];
const NAMES: Record<Style, string> = { luca: 'customise-glass-luca', maris: 'customise-glass-maris', niko: 'customise-glass-niko', rina: 'customise-glass-rina' };
const TILE = { ...SCREEN, cover: true };

interface Tile {
  button: St.Button;
  picture: Picture;
  cancel: () => void;
}

/** The glass one kind of surface is made of, each drawn over today's wallpaper, and how frosted Rina is once it's picked. */
export class GlassChoices implements Options {
  readonly actor = new St.BoxLayout({ style_class: 'kestrel-customise-options', orientation: Clutter.Orientation.VERTICAL });
  private readonly settings = settingsOf(GLASS);
  private readonly tiles = new Map<Style, Tile>();
  private readonly frost = new Slider(0);
  private readonly frostRow = new St.BoxLayout({ style_class: 'kestrel-customise-slider-row' });
  private baked = '';

  constructor(private readonly key: GlassKey, private readonly bakery: Bakery) {
    const row = new St.BoxLayout({ style_class: 'kestrel-customise-choices' });
    for (const style of STYLES) {
      const picture = new Picture(TILE);
      const button = namedChoice(picture.actor, t(NAMES[style]));
      button.connect('clicked', () => this.settings.set_string(key, style));
      this.tiles.set(style, { button, picture, cancel: () => {} });
      row.add_child(button);
    }
    this.frost.accessible_name = t('customise-glass-frost');
    this.frost.connect('notify::value', () => {
      if (Math.abs(this.frost.value - this.settings.get_double('rina-frost')) > 0.001) this.settings.set_double('rina-frost', this.frost.value);
    });
    this.frostRow.add_child(new St.Label({ text: t('customise-glass-frost'), y_align: Clutter.ActorAlign.CENTER }));
    this.frostRow.add_child(this.frost);
    this.actor.add_child(row);
    this.actor.add_child(this.frostRow);
    const changed = this.settings.connect('changed', () => this.sync());
    this.actor.connect('destroy', () => {
      this.settings.disconnect(changed);
      for (const tile of this.tiles.values()) tile.cancel();
    });
    this.sync();
  }

  private bake(from: string): void {
    this.baked = from;
    const uri = currentWallpaper();
    const scheme = isDark() ? 'dark' : 'light';
    for (const [style, tile] of this.tiles) {
      tile.cancel();
      tile.cancel = this.bakery.bake(materialFrost(style, scheme), uri ? Gio.File.new_for_uri(uri) : null, tile.picture.bounds, thumbnail => tile.picture.show(thumbnail));
    }
  }

  sync(): void {
    const from = `${currentWallpaper()} ${isDark()}`;
    if (from !== this.baked) this.bake(from);
    const chosen = this.settings.get_string(this.key);
    for (const [style, { button }] of this.tiles) button.checked = style === chosen;
    this.frostRow.visible = chosen === 'rina';
    this.frost.value = this.settings.get_double('rina-frost');
  }
}

/** Glass choices for whatever is picked, and the sheet with the rarer ones. */
export interface GlassHost {
  choices(key: GlassKey): GlassChoices;
  more(): void;
}
