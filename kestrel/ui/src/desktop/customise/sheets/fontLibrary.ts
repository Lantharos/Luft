import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import PangoCairo from 'gi://PangoCairo';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import { Sheet } from './sheet.js';

const BATCH = 24;

/** Each installed font named in its own face, found by typing part of its name. */
export function fontLibrary(current: string, chosen: (family: string) => void): Sheet {
  const families = PangoCairo.FontMap.get_default().list_families().map(family => family.get_name()).sort((a, b) => a.localeCompare(b));
  const list = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-list kestrel-customise-font-list', orientation: Clutter.Orientation.VERTICAL });
  const search = new St.Entry({ style_class: 'kestrel-customise-search', hint_text: t('customise-find-font'), can_focus: true, y_align: Clutter.ActorAlign.CENTER });
  search.set_primary_icon(new St.Icon({ icon_name: 'edit-find-symbolic', icon_size: 16 }));
  const rows = new Map<string, St.Button>();
  const matches = (family: string) => family.toLowerCase().includes(search.text.trim().toLowerCase());
  search.clutter_text.connect('text-changed', () => {
    for (const [family, row] of rows) row.visible = matches(family);
  });
  let next = 0;
  const source = GLib.idle_add(GLib.PRIORITY_LOW, () => {
    for (const family of families.slice(next, next + BATCH)) {
      const row = new St.Button({ style_class: 'kestrel-customise-font-row', can_focus: true, accessible_name: family, x_expand: true,
        child: new St.Label({ text: family, style: `font-family: "${family}";`, x_align: Clutter.ActorAlign.START }) });
      row.checked = family === current;
      row.visible = matches(family);
      row.connect('clicked', () => {
        for (const [shown, other] of rows) other.checked = shown === family;
        chosen(family);
      });
      rows.set(family, row);
      list.add_child(row);
    }
    next += BATCH;
    return next < families.length ? GLib.SOURCE_CONTINUE : GLib.SOURCE_REMOVE;
  });
  list.connect('destroy', () => {
    if (next < families.length) GLib.source_remove(source);
  });
  const sheet = new Sheet(t('customise-fonts'), search, list);
  sheet.actor.connect('notify::mapped', () => sheet.actor.mapped && search.grab_key_focus());
  return sheet;
}
