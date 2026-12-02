import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import type { OptionField } from '../../core/types.js';
import { CITIES, type City } from '../../kinds/time/cities.js';
import type { FieldEditor } from './field.js';

const SHOWN_MATCHES = 6;

/** The cities a world clock shows: the chosen ones to take away, and a search to add more up to its limit. */
export const citiesField: FieldEditor<Extract<OptionField, { type: 'cities' }>> = (field, options, changed) => {
  let chosen = [...options[field.key] as City[]];
  const box = new St.BoxLayout({ style_class: 'kestrel-widgets-option-list', orientation: Clutter.Orientation.VERTICAL, x_expand: true });
  const picked = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, x_expand: true });
  const search = new St.Entry({ style_class: 'kestrel-widgets-option-entry', hint_text: t('widgets-cities-search'), can_focus: true, x_expand: true,
    primary_icon: new St.Icon({ icon_name: 'edit-find-symbolic', icon_size: 15 }) });
  const matches = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, x_expand: true });
  const row = (city: City, icon: string, action: () => void) => {
    const content = new St.BoxLayout({ style_class: 'kestrel-widgets-option-row', x_expand: true });
    content.add_child(new St.Label({ text: city.name, x_expand: true, y_align: Clutter.ActorAlign.CENTER }));
    content.add_child(new St.Icon({ icon_name: icon, icon_size: 16 }));
    const button = new St.Button({ style_class: 'kestrel-widgets-option-item', child: content, can_focus: true, x_expand: true, accessible_name: city.name });
    button.connect('clicked', action);
    return button;
  };
  const fill = () => {
    picked.destroy_all_children();
    for (const city of chosen)
      picked.add_child(row(city, 'list-remove-symbolic', () => update(chosen.filter(other => other !== city))));
    const full = chosen.length >= field.most;
    search.visible = !full;
    matches.destroy_all_children();
    const query = search.text.trim().toLocaleLowerCase();
    if (full || !query) return;
    for (const city of CITIES.filter(candidate => candidate.name.toLocaleLowerCase().includes(query) && !chosen.some(other => other.name === candidate.name)).slice(0, SHOWN_MATCHES))
      matches.add_child(row(city, 'list-add-symbolic', () => {
        search.text = '';
        update([...chosen, city]);
      }));
  };
  const update = (cities: City[]) => {
    chosen = cities;
    changed({ [field.key]: chosen });
    fill();
  };
  search.clutter_text.connect('text-changed', fill);
  for (const child of [picked, search, matches]) box.add_child(child);
  fill();
  return box;
};
