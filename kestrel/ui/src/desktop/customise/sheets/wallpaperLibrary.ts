import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { choice, Picture } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../../shared/i18n/index.js';
import { collections, currentWallpaper, setWallpaper, stillsIn, thumbnailOf } from '../wallpapers.js';
import { Sheet } from './sheet.js';

const TILE = { width: 148, height: 92, radius: 12, cover: true };
const GAP = 10;
const COLUMNS = 4;

/** Every wallpaper there is, collection by collection. */
export function wallpaperLibrary(chosen: () => void): Sheet {
  const list = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-list', orientation: Clutter.Orientation.VERTICAL });
  const current = currentWallpaper();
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
      tile.checked = file.get_uri() === current;
      tile.connect('clicked', () => {
        setWallpaper(file);
        chosen();
      });
      layout.attach(tile, index % COLUMNS, Math.floor(index / COLUMNS), 1, 1);
      void thumbnailOf(file, TILE).then(thumbnail => thumbnail && picture.show(thumbnail));
    });
    list.add_child(grid);
  }
  return new Sheet(t('customise-wallpapers'), null, list);
}
