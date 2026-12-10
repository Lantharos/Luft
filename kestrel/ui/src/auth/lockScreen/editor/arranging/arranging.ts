import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { animateActor, Curve, Duration } from '../../../../shared/motion/motion.js';
import type { Monument } from '../../../monument/monument.js';
import type { LookSource } from '../../look/look.js';
import { moved, PARTS, type Part } from '../../look/places.js';
import { Guides } from './guides.js';
import { SizeKnob } from './sizeKnob.js';

export interface ArrangedParts {
  readonly actor: St.Widget;
  readonly monument: Monument;
  readonly widgets: St.Widget;
  readonly signIn: St.Widget;
}

const RING_OUTSET = 10;

function instantly(actors: Clutter.Actor[], change: (actor: Clutter.Actor) => void): void {
  for (const actor of actors) {
    actor.save_easing_state();
    actor.set_easing_duration(0);
    change(actor);
    actor.restore_easing_state();
  }
}

/** Moving the clock, the widgets and the sign-in area by dragging them to one of the places guides show. */
export class Arranging {
  private readonly guides: Guides;
  private readonly moving: Record<Part, St.Widget[]>;
  private readonly ring = new St.Widget({ style_class: 'kestrel-edit-ring kestrel-lock-ring', opacity: 0, reactive: false });
  private readonly frames = new Map<Part, St.Widget>();
  private readonly knob: SizeKnob;
  private dragged: Part | null = null;

  constructor(private readonly preview: ArrangedParts, private readonly look: LookSource, picked: (part: Part) => void) {
    const { time, date } = preview.monument.clock;
    this.moving = { clock: [time, date], widgets: [preview.widgets], signIn: [preview.signIn] };
    this.guides = new Guides(preview.actor, preview.monument.actor);
    for (const part of PARTS) {
      const frame = new St.Widget({ style_class: 'kestrel-lock-frame', reactive: false });
      this.frames.set(part, frame);
      preview.actor.add_child(frame);
    }
    preview.actor.add_child(this.ring);
    this.knob = new SizeKnob(look, () => this.scale, () => this.preview.monument.layout.spotOf('clock')?.height ?? 1);
    preview.actor.add_child(this.knob.actor);
    for (const part of PARTS) {
      const click = new Clutter.ClickGesture();
      click.connect('recognize', () => picked(part));
      this.moving[part][0].add_action(click);
      for (const actor of this.moving[part]) {
        actor.reactive = true;
        actor.track_hover = true;
        actor.set_cursor_type(Clutter.CursorType.GRAB);
        actor.connect('notify::hover', () => this.hover(PARTS.find(shown => this.moving[shown].some(moved => moved.hover)) ?? null));
        actor.set_easing_duration(Duration.standard);
        actor.set_easing_mode(Clutter.AnimationMode.EASE_OUT_CUBIC);
        actor.connect('notify::allocation', () => this.frame(part));
        this.draggable(part, actor);
      }
    }
  }

  select(part: Part | null): void {
    for (const [shown, frame] of this.frames) {
      if (shown === part) frame.add_style_pseudo_class('checked');
      else frame.remove_style_pseudo_class('checked');
    }
  }

  private outlined(part: Part): { x: number; y: number; width: number; height: number } {
    const { x, y, width, height } = this.preview.monument.layout.spotOf(part)!;
    const outset = RING_OUTSET * St.ThemeContext.get_for_stage(global.stage).scale_factor;
    return { x: x - outset, y: y - outset, width: width + 2 * outset, height: height + 2 * outset };
  }

  private get scale(): number {
    return this.preview.actor.get_transformed_size()[0] / this.preview.actor.width;
  }

  private frame(part: Part): void {
    if (!this.preview.monument.layout.spotOf(part)) return;
    const outline = this.outlined(part);
    this.frames.get(part)!.set(outline);
    if (part === 'clock') this.knob.place(outline);
  }

  private draggable(part: Part, handle: Clutter.Actor): void {
    const drag = new Clutter.PanGesture({ name: `Kestrel lock editor ${part}` });
    const offset = () => {
      const delta = drag.get_accumulated_delta_abs();
      return [delta.get_x() / this.scale, delta.get_y() / this.scale];
    };
    const spot = () => this.preview.monument.layout.spotOf(part)!;
    drag.connect('notify::state', () => {
      if (drag.state !== Clutter.GestureState.RECOGNIZING) return;
      this.dragged = part;
      this.hover(null);
      for (const actor of this.moving[part]) actor.set_cursor_type(Clutter.CursorType.GRABBING);
      const { width, height } = spot();
      this.guides.show(this.preview.monument.layout.area, width, height, this.look.look.places[part]);
    });
    drag.connect('pan-update', () => {
      const [x, y] = offset();
      instantly(this.moving[part], actor => actor.set_translation(x, y, 0));
      const rect = spot();
      this.guides.nearest({ ...rect, x: rect.x + x, y: rect.y + y });
    });
    drag.connect('end', () => {
      const [x, y] = offset();
      const rect = spot();
      const place = this.guides.nearest({ ...rect, x: rect.x + x, y: rect.y + y });
      this.settle(part);
      const { look } = this.look;
      if (place !== look.places[part]) this.look.look = { ...look, places: moved(look.places, part, place) };
    });
    drag.connect('cancel', () => this.settle(part));
    handle.add_action(drag);
  }

  private hover(part: Part | null): void {
    const shown = this.dragged ? null : part;
    if (shown) {
      this.ring.set(this.outlined(shown));
      this.preview.actor.set_child_above_sibling(this.ring, null);
    }
    animateActor(this.ring, { opacity: shown ? 255 : 0, duration: Duration.quick, curve: Curve.decelerate });
  }

  private settle(part: Part): void {
    this.dragged = null;
    for (const actor of this.moving[part]) actor.set_cursor_type(Clutter.CursorType.GRAB);
    this.guides.hide();
    for (const actor of this.moving[part]) actor.set_translation(0, 0, 0);
  }
}
