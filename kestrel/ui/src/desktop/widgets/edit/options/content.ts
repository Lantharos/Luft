import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import type { Material, OptionField, WidgetKind, WidgetOptions } from '../../core/types.js';
import { segmented } from '../segmented.js';
import { calendarsField } from './calendars.js';
import { citiesField } from './cities.js';
import type { FieldEditor, FieldHost } from './field.js';
import { momentField } from './moment.js';
import { photosField } from './photos.js';
import { choiceField, switchField, textField } from './simple.js';

const EDITORS: { [Type in OptionField['type']]: FieldEditor<Extract<OptionField, { type: Type }>> } = {
  choice: choiceField,
  switch: switchField,
  text: textField,
  moment: momentField,
  cities: citiesField,
  calendars: calendarsField,
  photos: photosField,
};

/** Steps out of the way of a window the options open, such as the file chooser, and returns to where it was. */
export type StepAside = () => () => void;

/** Whether a widget has anything to choose in its options: its material when it sits on a tile, and its own fields. */
export const hasOptions = (kind: WidgetKind): boolean => kind.ground === 'tile' || !!kind.options;

/** A widget's options, each change kept as it's made. */
export function widgetOptions(kind: WidgetKind, options: WidgetOptions, material: Material, saved: (options: WidgetOptions, material: Material) => void,
  stepAside: StepAside, glassMore: () => void): St.Widget {
  let draft = { ...options };
  let look = material;
  const host: FieldHost = {
    async stepAside(task) {
      const back = stepAside();
      try {
        return await task();
      } finally {
        back();
      }
    },
  };
  const box = new St.BoxLayout({ style_class: 'kestrel-widgets-options-box', orientation: Clutter.Orientation.VERTICAL, x_expand: true });
  box.add_child(new St.Label({ style_class: 'kestrel-widgets-options-title', text: kind.name() }));
  for (const field of kind.options?.() ?? []) {
    const editor = EDITORS[field.type] as FieldEditor;
    if (field.type !== 'switch') box.add_child(new St.Label({ style_class: 'kestrel-widgets-option-label', text: field.label }));
    box.add_child(editor(field, draft, patch => {
      draft = { ...draft, ...patch };
      saved(draft, look);
    }, host));
  }
  if (kind.ground === 'tile') {
    const looks = segmented<Material>([{ value: 'glass', label: t('widgets-look-glass') }, { value: 'plain', label: t('widgets-look-plain') }], look, picked => {
      look = picked;
      saved(draft, look);
    });
    const more = new St.Button({ style_class: 'kestrel-customise-more kestrel-customise-reset', label: t('customise-more'), can_focus: true, y_align: Clutter.ActorAlign.CENTER });
    more.connect('clicked', glassMore);
    const footer = new St.BoxLayout({ style_class: 'kestrel-customise-footer' });
    footer.add_child(looks);
    footer.add_child(more);
    box.add_child(footer);
  }
  return new St.ScrollView({ style_class: 'kestrel-widgets-options', child: box, hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, overlay_scrollbars: true });
}
