import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { glide } from '../../../shared/motion/motion.js';
import { scaleFactor } from '../core/sizes.js';
import type { WidgetKind } from '../core/types.js';
import type { Board } from '../desktop/grid.js';
import type { WidgetLayer } from '../desktop/layer.js';
import type { DropOutline } from './outline.js';
import { boardAt, landing, stretchedSize, type Target } from './placing.js';

interface DraggingHost {
  boards(): readonly Board[];
  moved(id: string, target: Target): void;
  clicked(id: string): void;
  kindOf(id: string): WidgetKind;
}

interface Press {
  id: string;
  resizing: boolean;
  x: number;
  y: number;
  started: boolean;
  target: Target | null;
}

const isPress = (type: Clutter.EventType) => type === Clutter.EventType.BUTTON_PRESS || type === Clutter.EventType.TOUCH_BEGIN;
const isMotion = (type: Clutter.EventType) => type === Clutter.EventType.MOTION || type === Clutter.EventType.TOUCH_UPDATE;
const isRelease = (type: Clutter.EventType) => type === Clutter.EventType.BUTTON_RELEASE || type === Clutter.EventType.TOUCH_END || type === Clutter.EventType.TOUCH_CANCEL;

/** Moving widgets by dragging them, and resizing them by their corner, with an outline of where they'll land. */
export class Dragging {
  private press: Press | null = null;
  private readonly corners = new WeakMap<Clutter.Actor, string>();

  constructor(overlay: St.Widget, private readonly layer: WidgetLayer, private readonly outline: DropOutline, private readonly host: DraggingHost) {
    overlay.connect('captured-event', (_actor, event) => this.handle(event));
  }

  kindName(id: string): string {
    return this.host.kindOf(id).name();
  }

  resizeBy(corner: Clutter.Actor, id: string): void {
    this.corners.set(corner, id);
  }

  private handle(event: Clutter.Event): boolean {
    const type = event.type();
    if (isPress(type) && (type !== Clutter.EventType.BUTTON_PRESS || event.get_button() === Clutter.BUTTON_PRIMARY)) return this.begin(event);
    if (!this.press) return Clutter.EVENT_PROPAGATE;
    if (isMotion(type)) return this.follow(event);
    if (isRelease(type)) return this.end(type === Clutter.EventType.TOUCH_CANCEL);
    return Clutter.EVENT_PROPAGATE;
  }

  private begin(event: Clutter.Event): boolean {
    const target = global.stage.get_event_actor(event);
    const corner = target && this.corners.get(target);
    const id = corner ?? this.layer.idOf(target);
    if (!id) return Clutter.EVENT_PROPAGATE;
    const [x, y] = event.get_coords();
    this.press = { id, resizing: !!corner, x, y, started: false, target: null };
    return Clutter.EVENT_STOP;
  }

  private follow(event: Clutter.Event): boolean {
    const press = this.press!;
    const [x, y] = event.get_coords();
    const [dx, dy] = [x - press.x, y - press.y];
    const threshold = St.Settings.get().drag_threshold * scaleFactor();
    if (!press.started && Math.hypot(dx, dy) < threshold) return Clutter.EVENT_STOP;
    press.started = true;
    const widget = this.layer.widget(press.id)!;
    const { rect, board } = widget.spot;
    const others = this.layer.widgets.filter(other => other.placed.id !== press.id).map(other => other.spot.rect);
    const actor = widget.rendered.actor;
    if (press.resizing) {
      const size = stretchedSize(this.host.kindOf(press.id), rect.width + dx, rect.height + dy);
      press.target = landing(board, rect.x, rect.y, size, others);
    } else {
      actor.remove_transition('translation-x');
      actor.remove_transition('translation-y');
      actor.set_translation(dx, dy, 0);
      this.layer.actor.set_child_above_sibling(actor, null);
      press.target = landing(boardAt(this.host.boards(), x, y, board), rect.x + dx, rect.y + dy, widget.placed.size, others);
    }
    this.outline.show(press.target?.rect ?? null);
    return Clutter.EVENT_STOP;
  }

  private end(cancelled: boolean): boolean {
    const press = this.press!;
    this.press = null;
    this.outline.show(null);
    const widget = this.layer.widget(press.id);
    if (!press.started) {
      if (!cancelled) this.host.clicked(press.id);
      return Clutter.EVENT_STOP;
    }
    if (press.target && !cancelled) this.host.moved(press.id, press.target);
    else if (widget) glide(widget.rendered.actor, { translation_x: 0, translation_y: 0 });
    return Clutter.EVENT_STOP;
  }

  cancel(): void {
    if (this.press) this.end(true);
  }
}
