import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { Switch } from '../../../../shared/popups/menu/switch.js';
import type { OptionField } from '../../core/types.js';
import { segmented } from '../segmented.js';
import type { FieldEditor } from './field.js';

type Of<Type extends OptionField['type']> = Extract<OptionField, { type: Type }>;

export const choiceField: FieldEditor<Of<'choice'>> = (field, options, changed) =>
  segmented(field.choices, options[field.key] as string, value => changed({ [field.key]: value }));

export const switchField: FieldEditor<Of<'switch'>> = (field, options, changed) => {
  const toggle = new Switch(!!options[field.key]);
  toggle.connect('notify::state', () => changed({ [field.key]: toggle.state }));
  const row = new St.BoxLayout({ style_class: 'kestrel-widgets-option-row', x_expand: true });
  row.add_child(new St.Label({ text: field.label, x_expand: true, y_align: Clutter.ActorAlign.CENTER }));
  row.add_child(toggle);
  const button = new St.Button({ style_class: 'kestrel-widgets-option-switch', child: row, can_focus: true, x_expand: true, accessible_name: field.label });
  button.connect('clicked', () => toggle.toggle());
  return button;
};

export const textField: FieldEditor<Of<'text'>> = (field, options, changed) => {
  const entry = new St.Entry({ style_class: 'kestrel-widgets-option-entry', text: (options[field.key] as string | undefined) ?? '', hint_text: field.placeholder ?? '',
    can_focus: true, x_expand: true, accessible_name: field.label });
  entry.clutter_text.connect('text-changed', () => changed({ [field.key]: entry.text }));
  return entry;
};
