import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import type { Rect } from '../desktop/grid.js';

/** The free spot on the desktop where the next widget would go, which opens the widget library. */
export class AddTile {
  readonly actor = new St.Button({ name: 'kestrel-widgets-add', style_class: 'kestrel-widgets-add', accessible_name: t('customise-add-widget'), can_focus: true,
    visible: false });

  constructor(opened: () => void) {
    const content = new St.BoxLayout({ style_class: 'kestrel-widgets-add-content', orientation: Clutter.Orientation.VERTICAL,
      x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
    content.add_child(new St.Icon({ icon_name: 'list-add-symbolic', style_class: 'kestrel-widgets-add-icon', x_align: Clutter.ActorAlign.CENTER }));
    content.add_child(new St.Label({ text: t('customise-add-widget'), x_align: Clutter.ActorAlign.CENTER }));
    this.actor.set_child(content);
    this.actor.set_cursor_type(Clutter.CursorType.POINTER);
    this.actor.connect('clicked', opened);
  }

  place(rect: Rect | null): void {
    this.actor.visible = !!rect;
    if (rect) this.actor.set({ x: rect.x, y: rect.y, width: rect.width, height: rect.height });
  }

  set open(open: boolean) {
    this.actor.checked = open;
  }
}
