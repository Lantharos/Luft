import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { footer } from '../pictures.js';
import { moreButton } from '../rows.js';
import type { Options } from '../selection/selection.js';
import { AccentChoices } from './accents.js';
import { styleOf, StyleTile, type StyleColors } from './styles.js';
import type { WallpaperLook } from '../themes/store.js';

export interface ColourSource {
  styleColors(): StyleColors | null;
  wallpaperColors(): string[];
  wallpaperLook(): WallpaperLook;
  accent(): string;
  watch(changed: () => void): () => void;
}

/** Light, dark or switching between them on a schedule, with the schedule behind More…, and the accent everything is drawn with. */
export class ColourChoices implements Options {
  readonly actor = new St.BoxLayout({ style_class: 'kestrel-customise-options', orientation: Clutter.Orientation.VERTICAL });
  private readonly tiles = (['light', 'dark', 'black', 'auto'] as const).map(style => new StyleTile(style));
  private readonly accents: AccentChoices;
  private readonly schedule: St.BoxLayout;

  constructor(private readonly source: ColourSource, more: () => void) {
    const styles = new St.BoxLayout({ style_class: 'kestrel-customise-choices' });
    for (const tile of this.tiles) styles.add_child(tile.button);
    this.accents = new AccentChoices(() => source.wallpaperColors(), () => source.accent());
    this.schedule = footer(moreButton(more));
    for (const part of [styles, this.accents.actor, this.schedule]) this.actor.add_child(part);
    this.sync();
  }

  sync(): void {
    const style = styleOf();
    for (const tile of this.tiles) tile.button.checked = tile.style === style;
    const colors = this.source.styleColors();
    if (colors) for (const tile of this.tiles) tile.paint(colors);
    this.accents.sync();
    this.schedule.visible = style === 'auto';
  }
}
