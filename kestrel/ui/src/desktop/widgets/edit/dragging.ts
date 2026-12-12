import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { animateActor, Curve, Duration, glide } from '../../../shared/motion/motion.js';
import { scaleFactor } from '../core/sizes.js';
import type { WidgetKind } from '../core/types.js';
import type { Board, Rect } from '../desktop/grid.js';
import type { WidgetLayer } from '../desktop/layer.js';
import type { DropOutline, SnapGhosts } from './outline.js';
import { boardAt, landing, stretchedSize, type Target } from './placing.js';

interface DraggingHost {
  boards(): readonly Board[];
  moved(id: string, target: Target): void;
  clicked(id: string): void;
  kindOf(id: string): WidgetKind;
  hovered(id: string | null): void;
  toDesk(x: number, y: number): [number, number];
}

interface Press {
  id: string;
  resizing: boolean;
  x: number;
  y: number;
  started: boolean;
  target: Target | null;
}

const RESIZING_OPACITY = 110;

const isPress = (type: Clutter.EventType) => type === Clutter.EventType.BUTTON_PRESS || type === Clutter.EventType.TOUCH_BEGIN;
const isMotion = (type: Clutter.EventType) => type === Clutter.EventType.MOTION || type === Clutter.EventType.TOUCH_UPDATE;
const isRelease = (type: Clutter.EventType) => type === Clutter.EventType.BUTTON_RELEASE || type === Clutter.EventType.TOUCH_END || type === Clutter.EventType.TOUCH_CANCEL;

/** Moving widgets by dragging them, and resizing them by their corner, with an outline of where they'll land. */
export class Dragging {
  private press: Press | null = null;
  private readonly corners = new Map<Clutter.Actor, string>();

  constructor(private readonly overlay: St.Widget, private readonly layer: WidgetLayer, private readonly outline: DropOutline, private readonly ghosts: SnapGhosts,
    private readonly host: DraggingHost) {
    overlay.connect('captured-event', (_actor, event) => this.handle(event));
  }

  resizeBy(corner: Clutter.Actor, id: string): void {
    this.corners.set(corner, id);
    corner.connect('destroy', () => this.corners.delete(corner));
  }

  private handle(event: Clutter.Event): boolean {
    const type = event.type();
    if (isPress(type) && (type !== Clutter.EventType.BUTTON_PRESS || event.get_button() === Clutter.BUTTON_PRIMARY)) return this.begin(event);
    if (!this.press) {
      if (isMotion(type)) this.hover(global.stage.get_event_actor(event));
      return Clutter.EVENT_PROPAGATE;
    }
    if (isMotion(type)) return this.follow(event);
    if (isRelease(type)) return this.end(type === Clutter.EventType.TOUCH_CANCEL);
    return Clutter.EVENT_PROPAGATE;
  }

  get busy(): boolean {
    return !!this.press;
  }

  cornerAt(x: number, y: number): string | null {
    for (const [corner, id] of this.corners) {
      if (!corner.mapped) continue;
      const [left, top] = corner.get_transformed_position();
      const [width, height] = corner.get_transformed_size();
      if (x >= left && x < left + width && y >= top && y < top + height) return id;
    }
    return null;
  }

  private hover(target: Clutter.Actor | null): void {
    const id = (target && this.corners.get(target)) ?? this.layer.idOf(target);
    this.overlay.set_cursor_type(this.layer.idOf(target) ? Clutter.CursorType.GRAB : Clutter.CursorType.INHERIT);
    this.host.hovered(id);
  }

  private begin(event: Clutter.Event): boolean {
    const corner = this.cornerAt(...event.get_coords());
    const [x, y] = this.host.toDesk(...event.get_coords());
    const id = corner ?? this.layer.idOf(global.stage.get_event_actor(event));
    if (!id) return Clutter.EVENT_PROPAGATE;
    this.press = { id, resizing: !!corner, x, y, started: false, target: null };
    return Clutter.EVENT_STOP;
  }

  private follow(event: Clutter.Event): boolean {
    const press = this.press!;
    const [x, y] = this.host.toDesk(...event.get_coords());
    const [dx, dy] = [x - press.x, y - press.y];
    const threshold = St.Settings.get().drag_threshold * scaleFactor();
    if (!press.started && Math.hypot(dx, dy) < threshold) return Clutter.EVENT_STOP;
    const widget = this.layer.widget(press.id)!;
    const { rect, board } = widget.spot;
    const others = this.layer.widgets.filter(other => other.placed.id !== press.id).map(other => other.spot.rect);
    if (!press.started) this.started(press, board, rect, others);
    press.started = true;
    const actor = widget.rendered.actor;
    if (press.resizing) {
      const kind = this.host.kindOf(press.id);
      const size = stretchedSize(kind, board, rect.width + dx, rect.height + dy);
      press.target = landing(board, rect.x, rect.y, size, others);
      const spans = kind.sizes.map(shown => board.sizeOf(shown));
      const within = (length: number, lengths: number[]) => Math.min(Math.max(length, Math.min(...lengths)), Math.max(...lengths));
      this.ghosts.stretch({ x: rect.x, y: rect.y, width: within(rect.width + dx, spans.map(span => span.width)), height: within(rect.height + dy, spans.map(span => span.height)) });
    } else {
      actor.remove_transition('translation-x');
      actor.remove_transition('translation-y');
      this.layer.actor.set_child_above_sibling(actor, null);
      press.target = landing(boardAt(this.host.boards(), x, y, board), rect.x + dx, rect.y + dy, widget.placed.size, others);
      const snapped = press.target?.rect;
      if (snapped) actor.set_translation(snapped.x - rect.x, snapped.y - rect.y, 0);
      else actor.set_translation(dx, dy, 0);
    }
    this.outline.show(press.target?.rect ?? null);
    return Clutter.EVENT_STOP;
  }

  private started(press: Press, board: Board, rect: Rect, others: Rect[]): void {
    this.host.hovered(null);
    if (!press.resizing) {
      this.overlay.set_cursor_type(Clutter.CursorType.GRABBING);
      return;
    }
    const sizes = this.host.kindOf(press.id).sizes;
    animateActor(this.layer.widget(press.id)!.rendered.actor, { opacity: RESIZING_OPACITY, duration: Duration.quick, curve: Curve.decelerate });
    const inPlace = (ghost: Rect | undefined): ghost is Rect => ghost?.x === rect.x && ghost.y === rect.y;
    this.ghosts.show(sizes.map(size => landing(board, rect.x, rect.y, size, others)?.rect).filter(inPlace));
  }

  private end(cancelled: boolean): boolean {
    const press = this.press!;
    this.press = null;
    this.outline.show(null);
    this.ghosts.show([]);
    this.overlay.set_cursor_type(Clutter.CursorType.INHERIT);
    const widget = this.layer.widget(press.id);
    if (widget && press.resizing) animateActor(widget.rendered.actor, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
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
