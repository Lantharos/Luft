import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { isDark } from '../../../../shared/display/scheme.js';
import type { ThumbnailBounds } from '../../../../shared/display/thumbnail.js';
import { t } from '../../../../shared/i18n/index.js';
import { MATERIALS, type LockLook, type LookSource, type Material, type Transition } from '../../look/look.js';
import { materialFrost } from '../../look/materials.js';
import { pictureFile } from '../../look/picture.js';
import type { Bakery } from './bakery.js';
import { namedChoice, Picture, row, Segments } from './tiles.js';

interface MaterialTile {
  button: St.Button;
  picture: Picture;
  cancel: () => void;
}

const NAMES: Record<Material, string> = {
  frosted: 'lock-editor-frosted',
  fluted: 'lock-editor-fluted',
  luca: 'lock-editor-luca',
  maris: 'lock-editor-maris',
  niko: 'lock-editor-niko',
  rina: 'lock-editor-rina',
  clear: 'lock-editor-clear',
};

const bakedFrom = (look: LockLook) => `${pictureFile(look)?.get_uri() ?? ''} ${isDark()}`;

export class GlassPage {
  readonly actor = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'kestrel-lock-page' });
  private readonly tiles = new Map<Material, MaterialTile>();
  private readonly transition: Segments<Transition>;
  private baked = '';

  constructor(private readonly look: LookSource, private readonly bakery: Bakery, bounds: ThumbnailBounds) {
    this.actor.add_child(row(MATERIALS.map(material => {
      const picture = new Picture(bounds);
      const button = namedChoice(picture.actor, t(NAMES[material]));
      button.connect('clicked', () => this.choose(material));
      this.tiles.set(material, { button, picture, cancel: () => {} });
      return button;
    })));

    this.transition = new Segments<Transition>([
      { value: 'fade', label: t('lock-editor-fade') },
      { value: 'slide', label: t('lock-editor-slide') },
    ], transition => (this.look.look = { ...this.look.look, transition }));
    this.actor.add_child(this.transition.actor);
    this.actor.connect('destroy', () => {
      for (const tile of this.tiles.values()) tile.cancel();
    });
  }

  private choose(material: Material): void {
    const { look } = this.look;
    this.look.look = { ...look, material, transition: material === 'rina' ? 'slide' : look.transition };
  }

  private bake(look: LockLook): void {
    this.baked = bakedFrom(look);
    const scheme = isDark() ? 'dark' : 'light';
    for (const [material, tile] of this.tiles) {
      tile.cancel();
      tile.cancel = this.bakery.bake(materialFrost(material, scheme), pictureFile(look), tile.picture.bounds, thumbnail => tile.picture.show(thumbnail));
    }
  }

  sync(look: LockLook): void {
    if (bakedFrom(look) !== this.baked) this.bake(look);
    for (const [material, { button }] of this.tiles) button.checked = material === look.material;
    this.transition.sync(look.transition, value => value === 'fade' || look.material !== 'clear');
  }
}
