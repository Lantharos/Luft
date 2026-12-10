import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { namedChoice } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { arrowOf, cursorThemes } from '../../../shared/display/xcursor.js';
import { t } from '../../../shared/i18n/index.js';
import { INTERFACE, settingsOf } from '../look/settings.js';
import { cursorPicture } from '../objects/window/cursorSample.js';
import { Sheet } from './sheet.js';

const PICTURE = 40;
const GAP = 10;
const COLUMNS = 5;

/** Every installed cursor theme, with the way to Settings for getting more. */
export function cursorLibrary(chosen: () => void, getMore: () => void): Sheet {
  const settings = settingsOf(INTERFACE);
  const layout = new Clutter.GridLayout({ column_spacing: GAP, row_spacing: GAP });
  const grid = new St.Widget({ layout_manager: layout });
  cursorThemes().forEach((theme, index) => {
    const tile = namedChoice(cursorPicture(arrowOf(theme, PICTURE), PICTURE, 'kestrel-customise-cursor-tile'), theme.name);
    tile.accessible_name = theme.name;
    tile.checked = theme.id === settings.get_string('cursor-theme');
    tile.connect('clicked', () => {
      settings.set_string('cursor-theme', theme.id);
      chosen();
    });
    layout.attach(tile, index % COLUMNS, Math.floor(index / COLUMNS), 1, 1);
  });
  const list = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-list', orientation: Clutter.Orientation.VERTICAL });
  list.add_child(grid);
  const more = new St.Button({ style_class: 'kestrel-customise-more kestrel-customise-reset', label: t('customise-cursor-get'), can_focus: true, y_align: Clutter.ActorAlign.CENTER });
  more.connect('clicked', getMore);
  return new Sheet(t('customise-cursors'), list, { header: more });
}
