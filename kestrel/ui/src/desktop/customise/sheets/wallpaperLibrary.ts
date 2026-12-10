import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import { choice, Picture, Segments } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../../shared/i18n/index.js';
import { ShuffleRows } from '../objects/wallpaper/shuffle.js';
import { textButton } from '../rows.js';
import { NameTheme } from '../themes/nameTheme.js';
import { applyTheme, themeFromWallpaper, type WallpaperLook } from '../themes/store.js';
import { collections, setWallpaper, shownWallpaper, thumbnailOf, wallpapersIn, type Slot } from '../wallpapers.js';
import { Sheet } from './sheet.js';

const TILE = { width: 148, height: 92, radius: 12, cover: true };
const GAP = 10;
const COLUMNS = 4;
const SLOTS: [Slot, string][] = [['both', 'customise-wallpaper-both'], ['light', 'customise-light'], ['dark', 'customise-dark']];

const nameOf = (uri: string) => Gio.File.new_for_uri(uri).get_basename()!.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ');

/** Every wallpaper there is, collection by collection, set for both styles or only the light or the dark one, shuffling them, and a theme made from today's. */
export function wallpaperLibrary(chosen: () => void, wallpaperLook: () => WallpaperLook): Sheet {
  let slot: Slot = 'both';
  const tiles = new Map<string, St.Button>();
  const showChosen = () => {
    const uri = shownWallpaper(slot);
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
  const shuffle = new ShuffleRows();
  list.add_child(shuffle.actor);
  for (const { name, folder } of collections()) {
    const wallpapers = wallpapersIn(folder);
    if (!wallpapers.length) continue;
    list.add_child(new St.Label({ style_class: 'kestrel-customise-sheet-heading', text: name }));
    const layout = new Clutter.GridLayout({ column_spacing: GAP, row_spacing: GAP });
    const grid = new St.Widget({ layout_manager: layout });
    wallpapers.forEach((file, index) => {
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
  const header = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-tools' });
  const naming = () => {
    const name = new NameTheme(nameOf(shownWallpaper()), t('customise-save'), named => {
      applyTheme(themeFromWallpaper(named, wallpaperLook()));
      chosen();
    });
    header.destroy_all_children();
    header.add_child(name.actor);
    name.focus();
  };
  header.add_child(slots.actor);
  header.add_child(textButton(t('customise-wallpaper-theme'), naming));
  return new Sheet(t('customise-wallpapers'), list, { header, sync: () => shuffle.sync() });
}
