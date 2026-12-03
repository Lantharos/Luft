import St from 'gi://St';

import { animateActor, Curve, Duration } from '../../../../shared/motion/motion.js';
import { anchored, type Rect } from '../../../monument/arrangement.js';
import { PLACES, shares, type Place } from '../../look/places.js';

const GUIDE_GAP = 24;

const center = ({ x, y, width, height }: Rect): [number, number] => [x + width / 2, y + height / 2];
const clamp = (value: number, least: number, most: number) => Math.min(Math.max(value, least), most);

/** The part's box shrunk into the third of the area its place belongs to, kept as close as it fits to where the part would sit. */
function target(place: Place, width: number, height: number, area: Rect, gap: number): Rect {
  const [across, down] = shares(place);
  const cell = { x: area.x + area.width / 3 * across * 2, y: area.y + area.height / 3 * down * 2, width: area.width / 3, height: area.height / 3 };
  const fit = Math.min(1, (cell.width - gap) / width, (cell.height - gap) / height);
  const [guideWidth, guideHeight] = [width * fit, height * fit];
  const [x, y] = center(anchored(place, width, height, area));
  return {
    x: clamp(x - guideWidth / 2, cell.x + gap / 2, cell.x + cell.width - gap / 2 - guideWidth),
    y: clamp(y - guideHeight / 2, cell.y + gap / 2, cell.y + cell.height - gap / 2 - guideHeight),
    width: guideWidth,
    height: guideHeight,
  };
}

/** Outlines of the places a part can go while it's dragged, with the one it would land in filled. */
export class Guides {
  private readonly shown = new Map<Place, St.Widget>();
  private spots: [Place, Rect][] = [];
  private lit: Place | null = null;

  constructor(private readonly parent: St.Widget, private readonly below: St.Widget) {}

  show(area: Rect, width: number, height: number, from: Place): void {
    const gap = GUIDE_GAP * St.ThemeContext.get_for_stage(global.stage).scale_factor;
    this.spots = PLACES.map(place => [place, target(place, width, height, area, gap)]);
    for (const [place, { x, y, width: spotWidth, height: spotHeight }] of this.spots) {
      const guide = new St.Widget({ name: `kestrel-lock-guide-${place}`, style_class: 'kestrel-lock-guide', x, y, width: spotWidth, height: spotHeight, opacity: 0 });
      this.parent.insert_child_below(guide, this.below);
      if (place !== from) animateActor(guide, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
      this.shown.set(place, guide);
    }
  }

  /** Fills the place nearest to where a part's box is now, and returns it. */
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
