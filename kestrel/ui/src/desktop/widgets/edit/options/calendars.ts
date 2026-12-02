import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { calendarEvents } from '../../../../shared/calendar/events.js';
import { t } from '../../../../shared/i18n/index.js';
import type { OptionField } from '../../core/types.js';
import type { FieldEditor } from './field.js';

/** Which calendars a widget shows, where choosing none means all of them. */
export const calendarsField: FieldEditor<Extract<OptionField, { type: 'calendars' }>> = (field, options, changed) => {
  const calendars = calendarEvents().calendars();
  let picked = new Set(options[field.key] as string[]);
  const list = new St.BoxLayout({ style_class: 'kestrel-widgets-option-list', orientation: Clutter.Orientation.VERTICAL, x_expand: true });
  if (!calendars.length) list.add_child(new St.Label({ style_class: 'kestrel-widgets-option-quiet', text: t('widgets-calendars-none') }));
  const checks = new Map<string, St.Icon>();
  const paint = () => {
    for (const [id, check] of checks) check.opacity = !picked.size || picked.has(id) ? 255 : 0;
  };
  for (const calendar of calendars) {
    const dot = new St.Widget({ style_class: 'kestrel-widgets-option-dot', style: `background-color: ${calendar.color};`, y_align: Clutter.ActorAlign.CENTER });
    const check = new St.Icon({ icon_name: 'object-select-symbolic', icon_size: 16 });
    checks.set(calendar.id, check);
    const row = new St.BoxLayout({ style_class: 'kestrel-widgets-option-row', x_expand: true });
    row.add_child(dot);
    row.add_child(new St.Label({ text: calendar.title, x_expand: true, y_align: Clutter.ActorAlign.CENTER }));
    row.add_child(check);
    const button = new St.Button({ style_class: 'kestrel-widgets-option-item', child: row, can_focus: true, x_expand: true, accessible_name: calendar.title });
    button.connect('clicked', () => {
      const shown = picked.size ? new Set(picked) : new Set(calendars.map(({ id }) => id));
      if (shown.has(calendar.id)) shown.delete(calendar.id);
      else shown.add(calendar.id);
      picked = shown.size === calendars.length || !shown.size ? new Set() : shown;
      paint();
      changed({ [field.key]: [...picked] });
    });
    list.add_child(button);
  }
  paint();
  return list;
};
