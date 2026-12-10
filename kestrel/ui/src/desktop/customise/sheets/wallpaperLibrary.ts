import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { choice, Picture, Segments } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../../shared/i18n/index.js';
import { BACKGROUND, settingsOf } from '../look/settings.js';
import { collections, currentWallpaper, setWallpaper, stillsIn, thumbnailOf, type Slot } from '../wallpapers.js';
import { Sheet } from './sheet.js';

const TILE = { width: 148, height: 92, radius: 12, cover: true };
const GAP = 10;
const COLUMNS = 4;
const SLOTS: [Slot, string][] = [['both', 'customise-wallpaper-both'], ['light', 'customise-light'], ['dark', 'customise-dark']];

/** Every wallpaper there is, collection by collection, set for both styles or only the light or the dark one. */
export function wallpaperLibrary(chosen: () => void): Sheet {
  const background = settingsOf(BACKGROUND);
  let slot: Slot = 'both';
  const tiles = new Map<string, St.Button>();
  const showChosen = () => {
    const uri = slot === 'both' ? currentWallpaper() : background.get_string(slot === 'dark' ? 'picture-uri-dark' : 'picture-uri');
    for (const [shown, tile] of tiles) tile.checked = shown === uri;
  };
  const slots = new Segments<Slot>(SLOTS.map(([value, name]) => ({ value, label: t(name) })), picked => {
    slot = picked;
    slots.sync(slot);
    showChosen();
  });
  slots.actor.y_align = Clutter.ActorAlign.CENTER;
  slots.sync(slot);
  const list = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-list', orientation: Clutter.Orientation.VERTICAL });
  for (const { name, folder } of collections()) {
    const stills = stillsIn(folder);
    if (!stills.length) continue;
    list.add_child(new St.Label({ style_class: 'kestrel-customise-sheet-heading', text: name }));
    const layout = new Clutter.GridLayout({ column_spacing: GAP, row_spacing: GAP });
    const grid = new St.Widget({ layout_manager: layout });
    stills.forEach((file, index) => {
      const picture = new Picture(TILE);
      const tile = choice(picture.actor);
      tile.accessible_name = file.get_basename()!.replace(/\.[^.]+$/, '');
      tiles.set(file.get_uri(), tile);
      tile.connect('clicked', () => {
        setWallpaper(file, slot);
        chosen();
      });
      layout.attach(tile, index % COLUMNS, Math.floor(index / COLUMNS), 1, 1);
      void thumbnailOf(file, TILE).then(thumbnail => thumbnail && picture.show(thumbnail));
    });
    list.add_child(grid);
  }
  showChosen();
  return new Sheet(t('customise-wallpapers'), slots.actor, list);
}
