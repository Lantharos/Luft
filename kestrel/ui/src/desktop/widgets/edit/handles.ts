import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import { animateActor, Curve, Duration } from '../../../shared/motion/motion.js';
import { CORNERS, scaleFactor } from '../core/sizes.js';
import type { WidgetKind } from '../core/types.js';
import type { ShownWidget } from '../desktop/layer.js';

const BUTTON_INSET = 14;
const KNOB_SIZE = 26;
const KNOB_INSET = 4;
const RING_OUTSET = 5;

interface Handle {
  ring: St.Widget;
  knob: St.Button | null;
}

/** What each widget shows while editing: a ring that lights up under the pointer, a remove button, and a knob to resize it by. */
export class WidgetHandles {
  readonly actor = new St.Widget({ layout_manager: new Clutter.FixedLayout(), width: global.stage.width, height: global.stage.height });
  private readonly handles = new Map<string, Handle>();
  private hovered: string | null = null;

  constructor(private readonly kindOf: (id: string) => WidgetKind, private readonly remove: (id: string) => void, private readonly resizeBy: (knob: Clutter.Actor, id: string) => void) {}

  layout(widgets: readonly ShownWidget[]): void {
    this.actor.destroy_all_children();
    this.handles.clear();
    const scale = scaleFactor();
    for (const widget of widgets) {
      const { id } = widget.placed;
      const { rect } = widget.spot;
      const kind = this.kindOf(id);
      const outset = RING_OUTSET * scale;
      const ring = new St.Widget({ style_class: 'kestrel-edit-ring', x: rect.x - outset, y: rect.y - outset, width: rect.width + 2 * outset, height: rect.height + 2 * outset, opacity: 0,
        style: `border-radius: ${CORNERS + RING_OUTSET}px;` });
      const remove = new St.Button({ style_class: 'kestrel-widgets-remove', child: new St.Icon({ icon_name: 'list-remove-symbolic' }),
        accessible_name: t('widgets-remove', { name: kind.name() }), can_focus: true, x: rect.x - BUTTON_INSET * scale, y: rect.y - BUTTON_INSET * scale });
      remove.connect('clicked', () => this.remove(id));
      this.actor.add_child(ring);
      this.actor.add_child(remove);
      const knob = kind.sizes.length > 1 ? this.knob(rect.x + rect.width, rect.y + rect.height, id) : null;
      this.handles.set(id, { ring, knob });
    }
    if (this.hovered) this.hover(this.hovered);
  }

  private knob(right: number, bottom: number, id: string): St.Button {
    const knob = new St.Button({ style_class: 'kestrel-widgets-knob', child: new St.Icon({ icon_name: 'view-fullscreen-symbolic', style_class: 'kestrel-widgets-knob-icon' }) });
    knob.set_cursor_type(Clutter.CursorType.SE_RESIZE);
    knob.set_pivot_point(0.5, 0.5);
    this.actor.add_child(knob);
    const [size, inset] = [KNOB_SIZE * scaleFactor(), KNOB_INSET * scaleFactor()];
    knob.set_size(size, size);
    knob.set_position(Math.round(right - size + inset), Math.round(bottom - size + inset));
    this.resizeBy(knob, id);
    return knob;
  }

  hover(id: string | null): void {
    this.hovered = id;
    for (const [shown, { ring, knob }] of this.handles) {
      const lit = shown === id;
      animateActor(ring, { opacity: lit ? 255 : 0, duration: Duration.quick, curve: Curve.decelerate });
      if (knob) animateActor(knob, { scale_x: lit ? 1.12 : 1, scale_y: lit ? 1.12 : 1, duration: Duration.quick, curve: Curve.decelerate });
    }
  }

  /** Lights every widget for a moment, so it's clear they can all be picked up. */
  greet(): void {
    let delay = 0;
    for (const { ring } of this.handles.values()) {
      ring.opacity = 0;
      animateActor(ring, { opacity: 255, delay, duration: Duration.moderate, curve: Curve.decelerate,
        onStopped: () => animateActor(ring, { opacity: 0, delay: Duration.moderate, duration: Duration.slow, curve: Curve.gentle }) });
      delay += 60;
    }
  }
}
