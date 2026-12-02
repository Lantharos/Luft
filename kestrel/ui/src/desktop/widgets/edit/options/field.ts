import type Clutter from 'gi://Clutter';

import type { OptionField, WidgetOptions } from '../../core/types.js';

export interface FieldHost {
  /** Runs something that shows its own window, such as the file chooser, with the dialog out of its way. */
  stepAside<Result>(task: () => Promise<Result>): Promise<Result>;
}

export type FieldEditor<Field extends OptionField = OptionField> =
  (field: Field, options: WidgetOptions, changed: (patch: WidgetOptions) => void, host: FieldHost) => Clutter.Actor;
