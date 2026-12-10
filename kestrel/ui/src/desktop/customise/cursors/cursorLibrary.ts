import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { namedChoice } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { arrowOf, cursorThemes, type CursorTheme } from '../../../shared/display/xcursor.js';
import { t } from '../../../shared/i18n/index.js';
import { INTERFACE, settingsOf } from '../look/settings.js';
import { cursorPicture } from '../objects/window/cursorSample.js';
import { line } from '../pictures.js';
import { textButton } from '../rows.js';
import { Sheet } from '../sheets/sheet.js';
import { removable, removeCursorTheme } from './removal.js';

const PICTURE = 40;
const GAP = 10;
const COLUMNS = 5;

export interface CursorLinks {
  getMore(): void;
  showFolder(): void;
}

/** Every installed cursor theme, removing the ones the person added, with the ways to Settings for more and to their folder. */
export function cursorLibrary(chosen: () => void, links: CursorLinks): Sheet {
  const settings = settingsOf(INTERFACE);
  const layout = new Clutter.GridLayout({ column_spacing: GAP, row_spacing: GAP });
  const grid = new St.Widget({ layout_manager: layout });
  const actions = line();
  let removing: CursorTheme | null = null;

  const confirm = () => {
    actions.destroy_all_children();
    if (!removing) return;
    const theme = removing;
    actions.add_child(textButton(t('customise-cursor-remove-sure', { theme: theme.name }), () => {
      removing = null;
      if (theme.id === settings.get_string('cursor-theme')) settings.reset('cursor-theme');
      removeCursorTheme(theme);
      list();
    }));
  };

  const removeButton = (theme: CursorTheme) => {
    const button = new St.Button({ style_class: 'kestrel-customise-tile-remove', child: new St.Icon({ icon_name: 'window-close-symbolic', icon_size: 12 }),
      accessible_name: t('customise-cursor-remove', { theme: theme.name }), can_focus: true, x_align: Clutter.ActorAlign.END, y_align: Clutter.ActorAlign.START });
    button.connect('clicked', () => {
      removing = theme;
      confirm();
    });
    return button;
  };

  const tileOf = (theme: CursorTheme): Clutter.Actor => {
    const tile = namedChoice(cursorPicture(arrowOf(theme, PICTURE), PICTURE, 'kestrel-customise-cursor-tile'), theme.name);
    tile.checked = theme.id === settings.get_string('cursor-theme');
    tile.connect('clicked', () => {
      settings.set_string('cursor-theme', theme.id);
      chosen();
    });
    if (!removable(theme)) return tile;
    const holder = new St.Widget({ layout_manager: new Clutter.BinLayout(), track_hover: true });
    const remove = removeButton(theme);
    const reveal = () => (remove.opacity = holder.hover || remove.has_key_focus() ? 255 : 0);
    holder.connect('notify::hover', reveal);
    remove.connect('key-focus-in', reveal);
    remove.connect('key-focus-out', reveal);
    reveal();
    holder.add_child(tile);
    holder.add_child(remove);
    return holder;
  };

  const list = () => {
    grid.destroy_all_children();
    cursorThemes().forEach((theme, index) => layout.attach(tileOf(theme), index % COLUMNS, Math.floor(index / COLUMNS), 1, 1));
    confirm();
  };
  list();

  const body = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-list', orientation: Clutter.Orientation.VERTICAL });
  body.add_child(grid);
  body.add_child(actions);
  const header = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-tools' });
  header.add_child(textButton(t('customise-cursor-folder'), links.showFolder));
  header.add_child(textButton(t('customise-cursor-get'), links.getMore));
  return new Sheet(t('customise-cursors'), body, { header });
}
