import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import PangoCairo from 'gi://PangoCairo';
import St from 'gi://St';

import { Segments } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../../shared/i18n/index.js';
import { INTERFACE, settingsOf } from '../look/settings.js';
import { familyOf, setFamily, type FontSlot } from '../objects/text.js';
import { Sheet } from './sheet.js';

const BATCH = 24;

interface Row {
  readonly button: St.Button;
  readonly monospace: boolean;
}

/** Each installed font named in its own face, found by typing part of its name, for the interface or for code. */
export function fontLibrary(manage: () => void): Sheet {
  const settings = settingsOf(INTERFACE);
  const families = PangoCairo.FontMap.get_default().list_families().sort((a, b) => a.get_name().localeCompare(b.get_name()));
  const list = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-list kestrel-customise-font-list', orientation: Clutter.Orientation.VERTICAL });
  const search = new St.Entry({ style_class: 'kestrel-customise-search', hint_text: t('customise-find-font'), can_focus: true, y_align: Clutter.ActorAlign.CENTER });
  search.set_primary_icon(new St.Icon({ icon_name: 'edit-find-symbolic', icon_size: 16 }));
  const rows = new Map<string, Row>();
  let slot: FontSlot = 'font-name';
  const fits = (family: string, { monospace }: Row) =>
    (slot === 'font-name' || monospace) && family.toLowerCase().includes(search.text.trim().toLowerCase());
  const show = () => {
    const current = familyOf(settings.get_string(slot));
    for (const [family, row] of rows) {
      row.button.visible = fits(family, row);
      row.button.checked = family === current;
    }
  };
  const slots = new Segments<FontSlot>([{ value: 'font-name', label: t('customise-font-interface') }, { value: 'monospace-font-name', label: t('customise-font-monospace') }],
    picked => {
      slot = picked;
      slots.sync(slot);
      show();
    });
  slots.actor.y_align = Clutter.ActorAlign.CENTER;
  slots.sync(slot);
  search.clutter_text.connect('text-changed', show);
  let next = 0;
  const source = GLib.idle_add(GLib.PRIORITY_LOW, () => {
    for (const family of families.slice(next, next + BATCH)) {
      const name = family.get_name();
      const button = new St.Button({ style_class: 'kestrel-customise-font-row', can_focus: true, accessible_name: name, x_expand: true,
        child: new St.Label({ text: name, style: `font-family: "${name}";`, x_align: Clutter.ActorAlign.START }) });
      button.connect('clicked', () => {
        setFamily(name, slot);
        show();
      });
      const row = { button, monospace: family.is_monospace };
      rows.set(name, row);
      button.visible = fits(name, row);
      button.checked = name === familyOf(settings.get_string(slot));
      list.add_child(button);
    }
    next += BATCH;
    return next < families.length ? GLib.SOURCE_CONTINUE : GLib.SOURCE_REMOVE;
  });
  list.connect('destroy', () => {
    if (next < families.length) GLib.source_remove(source);
  });
  const header = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-tools' });
  header.add_child(slots.actor);
  header.add_child(search);
  const manager = new St.Button({ style_class: 'kestrel-customise-more kestrel-customise-reset', label: t('customise-fonts-manage'), can_focus: true, y_align: Clutter.ActorAlign.CENTER });
  manager.connect('clicked', manage);
  header.add_child(manager);
  const sheet = new Sheet(t('customise-fonts'), list, { header });
  sheet.actor.connect('notify::mapped', () => sheet.actor.mapped && search.grab_key_focus());
  return sheet;
}
