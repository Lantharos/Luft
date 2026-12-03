import St from 'gi://St';

import { animateActor, Curve, Duration } from '../../../../shared/motion/motion.js';
import { anchored, type Rect } from '../../../monument/arrangement.js';
import { PLACES, type Place } from '../../look/places.js';

const center = ({ x, y, width, height }: Rect): [number, number] => [x + width / 2, y + height / 2];

/** Outlines of every place a part can go while it's dragged, with the one it would land in lit. */
export class Guides {
  private readonly shown = new Map<Place, St.Widget>();
  private spots: [Place, Rect][] = [];
  private lit: Place | null = null;

  constructor(private readonly parent: St.Widget, private readonly below: St.Widget) {}

  show(area: Rect, width: number, height: number): void {
    this.spots = PLACES.map(place => [place, anchored(place, width, height, area)]);
    for (const [place, { x, y, width: spotWidth, height: spotHeight }] of this.spots) {
      const guide = new St.Widget({ name: `kestrel-lock-guide-${place}`, style_class: 'kestrel-lock-guide', x, y, width: spotWidth, height: spotHeight, opacity: 0 });
      this.parent.insert_child_below(guide, this.below);
      animateActor(guide, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
      this.shown.set(place, guide);
    }
  }

  /** Lights the place nearest to where a part's box is now, and returns it. */
  nearest(rect: Rect): Place {
    const [x, y] = center(rect);
    const distance = (spot: Rect) => Math.hypot(center(spot)[0] - x, center(spot)[1] - y);
    const [place] = this.spots.reduce((best, next) => (distance(next[1]) < distance(best[1]) ? next : best));
    if (place !== this.lit) {
      if (this.lit) this.shown.get(this.lit)!.remove_style_pseudo_class('checked');
      this.shown.get(place)!.add_style_pseudo_class('checked');
      this.lit = place;
    }
    return place;
  }

  hide(): void {
    for (const guide of this.shown.values())
      animateActor(guide, { opacity: 0, duration: Duration.quick, curve: Curve.decelerate, onStopped: () => guide.destroy() });
    this.shown.clear();
    this.lit = null;
  }
}
