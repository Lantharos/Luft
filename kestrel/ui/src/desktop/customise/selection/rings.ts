import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import { animateActor, Curve, Duration } from '../../../shared/motion/motion.js';
import { scaleFactor } from '../../widgets/core/sizes.js';
import { deskBox } from '../lift/lift.js';
import type { Area } from '../toolbar.js';

/** What a ring goes around: an actor on the lifted desktop, followed as it moves, or a fixed area of it. */
export interface Outline {
  of: Clutter.Actor | Area;
  radius: number;
}

const OUTSET = 5;
const MOVES = ['notify::allocation', 'notify::translation-x', 'notify::translation-y', 'notify::scale-x', 'notify::scale-y'];

export const areaOf = ({ of }: Outline): Area => of instanceof Clutter.Actor ? deskBox(of) : of;

const keyOf = ({ of }: Outline): Clutter.Actor | string => of instanceof Clutter.Actor ? of : [of.x, of.y, of.width, of.height].map(Math.round).join(',');

/** Lays a ring out around its actor in the same pass the actor is laid out, so it never trails behind. */
class Around extends Clutter.Constraint {
  static {
    GObject.registerClass(this);
  }

  declare private target: Clutter.Actor;
  declare private outset: number;

  static of(target: Clutter.Actor, outset: number): Around {
    const around = new Around();
    around.target = target;
    around.outset = outset;
    return around;
  }

  vfunc_update_allocation(_actor: Clutter.Actor, box: Clutter.ActorBox): void {
    const { x, y, width, height } = deskBox(this.target);
    box.init_rect(x - this.outset, y - this.outset, width + 2 * this.outset, height + 2 * this.outset);
  }
}

/** The rings around what's picked and what's under the pointer. */
export class Rings {
  readonly actor = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  private readonly shown = new Map<Clutter.Actor | string, St.Widget>();

  show(selected: readonly Outline[], hovered: readonly Outline[] = []): void {
    const gone = new Map(this.shown);
    for (const [outline, checked] of [...selected.map(outline => [outline, true] as const), ...hovered.map(outline => [outline, false] as const)]) {
      const key = keyOf(outline);
      gone.delete(key);
      const ring = this.shown.get(key) ?? this.ring(key, outline);
      if (checked) ring.add_style_pseudo_class('checked');
      else ring.remove_style_pseudo_class('checked');
    }
    for (const [key, ring] of gone) {
      this.shown.delete(key);
      animateActor(ring, { opacity: 0, duration: Duration.quick, curve: Curve.gentle, onStopped: () => ring.destroy() });
    }
  }

  private ring(key: Clutter.Actor | string, { of, radius }: Outline): St.Widget {
    const outset = OUTSET * scaleFactor();
    const ring = new St.Widget({ style_class: 'kestrel-edit-ring', opacity: 0, style: `border-radius: ${radius + OUTSET}px;` });
    if (of instanceof Clutter.Actor) {
      ring.add_constraint(Around.of(of, outset));
      of.connectObject(...MOVES.flatMap(signal => [signal, () => ring.queue_relayout()]), 'destroy', () => ring.destroy(), ring);
    } else ring.set({ x: Math.round(of.x - outset), y: Math.round(of.y - outset), width: Math.round(of.width + 2 * outset), height: Math.round(of.height + 2 * outset) });
    ring.connect('destroy', () => this.shown.get(key) === ring && this.shown.delete(key));
    this.actor.add_child(ring);
    this.shown.set(key, ring);
    animateActor(ring, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
    return ring;
  }
}
