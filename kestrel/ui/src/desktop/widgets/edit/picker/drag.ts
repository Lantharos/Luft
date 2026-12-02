import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { pixelsOf, scaleFactor } from '../../core/sizes.js';
import type { PickerHost } from './picker.js';
import type { Preview, PreviewHandlers } from './preview.js';

interface Held {
  item: Preview;
  grab: Clutter.Grab;
  x: number;
  y: number;
  ghost: Clutter.Clone | null;
}

/** Adding widgets from the picker by clicking one, or dragging it out onto the desktop. */
export class PickerDrag implements PreviewHandlers {
  private held: Held | null = null;

  constructor(private readonly sheet: St.Widget, private readonly host: PickerHost) {}

  pressed(item: Preview, event: Clutter.Event): boolean {
    const type = event.type();
    if (type === Clutter.EventType.KEY_PRESS) {
      const key = event.get_key_symbol();
      if (key !== Clutter.KEY_Return && key !== Clutter.KEY_KP_Enter && key !== Clutter.KEY_space) return Clutter.EVENT_PROPAGATE;
      this.host.add(item.kind.id, item.size);
      return Clutter.EVENT_STOP;
    }
    if (type === Clutter.EventType.BUTTON_PRESS || type === Clutter.EventType.TOUCH_BEGIN) {
      if (this.held || (type === Clutter.EventType.BUTTON_PRESS && event.get_button() !== Clutter.BUTTON_PRIMARY)) return Clutter.EVENT_STOP;
      const [x, y] = event.get_coords();
      this.held = { item, grab: global.stage.grab(item.picture), x, y, ghost: null };
      return Clutter.EVENT_STOP;
    }
    const held = this.held;
    if (!held || held.item !== item) return Clutter.EVENT_PROPAGATE;
    if (type === Clutter.EventType.MOTION || type === Clutter.EventType.TOUCH_UPDATE) {
      this.follow(held, ...event.get_coords());
      return Clutter.EVENT_STOP;
    }
    if (type === Clutter.EventType.BUTTON_RELEASE || type === Clutter.EventType.TOUCH_END || type === Clutter.EventType.TOUCH_CANCEL) {
      this.release(held, type === Clutter.EventType.TOUCH_CANCEL, ...event.get_coords());
      return Clutter.EVENT_STOP;
    }
    return Clutter.EVENT_PROPAGATE;
  }

  private corner(held: Held, x: number, y: number): [number, number] {
    const { width, height } = pixelsOf(held.item.size);
    return [x - width / 2, y - height / 2];
  }

  private outsideSheet(x: number, y: number): boolean {
    const [left, top] = this.sheet.get_transformed_position();
    return x < left || x > left + this.sheet.width || y < top || y > top + this.sheet.height;
  }

  private follow(held: Held, x: number, y: number): void {
    if (!held.ghost && Math.hypot(x - held.x, y - held.y) < St.Settings.get().drag_threshold * scaleFactor()) return;
    if (!held.ghost) {
      held.ghost = new Clutter.Clone({ source: held.item.picture, opacity: 220, reactive: false });
      this.sheet.get_parent()!.add_child(held.ghost);
    }
    held.ghost.set_position(x - held.ghost.width / 2, y - held.ghost.height / 2);
    const [left, top] = this.corner(held, x, y);
    if (this.outsideSheet(x, y)) this.host.showDrop(held.item.size, left, top);
    else this.host.showDrop(held.item.size, null);
  }

  private release(held: Held, cancelled: boolean, x: number, y: number): void {
    this.held = null;
    held.grab.dismiss();
    held.ghost?.destroy();
    this.host.showDrop(held.item.size, null);
    if (cancelled) return;
    if (!held.ghost) this.host.add(held.item.kind.id, held.item.size);
    else if (this.outsideSheet(x, y)) this.host.dropAt(held.item.kind.id, held.item.size, ...this.corner(held, x, y));
  }
}
