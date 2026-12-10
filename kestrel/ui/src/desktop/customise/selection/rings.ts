import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { animateActor, Curve, Duration } from '../../../shared/motion/motion.js';
import { scaleFactor } from '../../widgets/core/sizes.js';
import type { Area } from '../toolbar.js';

export interface Outline {
  area: Area;
  radius: number;
}

const OUTSET = 5;

const keyOf = ({ area, radius }: Outline) => [area.x, area.y, area.width, area.height, radius].map(Math.round).join(',');

/** The rings around what's picked and what's under the pointer. */
export class Rings {
  readonly actor = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  private readonly shown = new Map<string, St.Widget>();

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

  private ring(key: string, { area, radius }: Outline): St.Widget {
    const outset = OUTSET * scaleFactor();
    const ring = new St.Widget({ style_class: 'kestrel-edit-ring', opacity: 0, x: Math.round(area.x - outset), y: Math.round(area.y - outset),
      width: Math.round(area.width + 2 * outset), height: Math.round(area.height + 2 * outset), style: `border-radius: ${radius + OUTSET}px;` });
    this.actor.add_child(ring);
    this.shown.set(key, ring);
    animateActor(ring, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
    return ring;
  }
}
