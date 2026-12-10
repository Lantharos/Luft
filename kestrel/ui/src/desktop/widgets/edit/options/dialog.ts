import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { ModalDialog } from '../../../../shared/dialogs/modalDialog.js';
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

/** Steps out of the way of a window the dialog opens, such as the file chooser, and returns to where it was. */
export type StepAside = () => () => void;

/** Whether a widget has anything to choose in its options: its material when it sits on a tile, and its own fields. */
export const hasOptions = (kind: WidgetKind): boolean => kind.ground === 'tile' || !!kind.options;

/** A widget's options in a dialog; nothing changes on the desktop until they are kept. */
export function editOptions(kind: WidgetKind, options: WidgetOptions, material: Material, saved: (options: WidgetOptions, material: Material) => void,
  stepAside: StepAside): void {
  let draft = { ...options };
  let look = material;
  const dialog = new ModalDialog({ styleClass: 'kestrel-widgets-options', destroyOnClose: false });
  const host: FieldHost = {
    async stepAside(task) {
      dialog.close();
      const back = stepAside();
      try {
        return await task();
      } finally {
        back();
        dialog.open();
      }
    },
  };
  const box = new St.BoxLayout({ style_class: 'kestrel-widgets-options-box', orientation: Clutter.Orientation.VERTICAL, x_expand: true });
  box.add_child(new St.Label({ style_class: 'kestrel-widgets-options-title', text: kind.name() }));
  if (kind.ground === 'tile') {
    box.add_child(new St.Label({ style_class: 'kestrel-widgets-option-label', text: t('widgets-look') }));
    box.add_child(segmented<Material>([{ value: 'glass', label: t('widgets-look-glass') }, { value: 'plain', label: t('widgets-look-plain') }], look,
      picked => (look = picked)));
  }
  for (const field of kind.options?.() ?? []) {
    const editor = EDITORS[field.type] as FieldEditor;
    if (field.type !== 'switch') box.add_child(new St.Label({ style_class: 'kestrel-widgets-option-label', text: field.label }));
    box.add_child(editor(field, draft, patch => (draft = { ...draft, ...patch }), host));
  }
  dialog.contentLayout.add_child(new St.ScrollView({ child: box, hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, overlay_scrollbars: true }));
  const finish = (keep: boolean) => {
    dialog.close();
    dialog.connect('closed', () => dialog.destroy());
    if (keep) saved(draft, look);
  };
  dialog.setButtons([
    { label: t('widgets-cancel'), key: Clutter.KEY_Escape, action: () => finish(false) },
    { label: t('widgets-keep'), default: true, action: () => finish(true) },
  ]);
  dialog.open();
}
