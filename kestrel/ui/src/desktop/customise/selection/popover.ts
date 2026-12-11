import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { styleSurface } from '../../../appearance/glass/kestrelGlass.js';
import { onPixels } from '../../../shared/display/graphics.js';
import { animateActor, Curve, Duration, Spring, stillMotion } from '../../../shared/motion/motion.js';
import { scaleFactor } from '../../widgets/core/sizes.js';
import type { Area } from '../toolbar.js';

const GAP = 12;
const SHIFT = 10;

export type Side = 'below' | 'above' | 'right' | 'left';

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** The small glass beside a picked thing holding its options, on whichever side keeps it most centred on it, inside the lifted desktop and clear of what it's for. */
export class Popover {
  readonly actor = new St.Bin({ name: 'kestrel-customise-popover', style_class: 'kestrel-customise-popover', reactive: true, opacity: 0 });
  private side: Side = 'below';

  constructor(content: Clutter.Actor) {
    styleSurface(this.actor, 22);
    this.actor.set_child(content);
    this.actor.set_pivot_point(0.5, 0.5);
  }

  place(anchor: Area, room: Area, side?: Side): void {
    const [, width] = this.actor.get_preferred_width(-1);
    const [, height] = this.actor.get_preferred_height(width);
    const gap = GAP * scaleFactor();
    const middle = { x: anchor.x + anchor.width / 2 - width / 2, y: anchor.y + anchor.height / 2 - height / 2 };
    const spots: Record<Side, [number, number]> = {
      below: [middle.x, anchor.y + anchor.height + gap],
      above: [middle.x, anchor.y - gap - height],
      right: [anchor.x + anchor.width + gap, middle.y],
      left: [anchor.x - gap - width, middle.y],
    };
    const fits = ([x, y]: [number, number], side: Side) => side === 'below' || side === 'above'
      ? y >= room.y && y + height <= room.y + room.height
      : x >= room.x && x + width <= room.x + room.width;
    const inside = ([x, y]: [number, number]): [number, number] => [clamp(x, room.x, room.x + room.width - width), clamp(y, room.y, room.y + room.height - height)];
    const offCentre = (spot: [number, number]) => {
      const [x, y] = inside(spot);
      return Math.abs(x - spot[0]) + Math.abs(y - spot[1]);
    };
    const sides = side ? [side] : (Object.keys(spots) as Side[]).filter(side => fits(spots[side], side));
    this.side = sides.reduce<Side | null>((best, side) => best && offCentre(spots[best]) <= offCentre(spots[side]) ? best : side, null) ?? 'below';
    const [x, y] = inside(sides.length ? spots[this.side] : [middle.x, anchor.y + gap]);
    this.actor.set_position(onPixels(this.actor, x), onPixels(this.actor, y));
  }

  private get away(): [number, number] {
    const shift = SHIFT * scaleFactor();
    return { below: [0, -shift], above: [0, shift], right: [-shift, 0], left: [shift, 0] }[this.side] as [number, number];
  }

  open(): void {
    const [x, y] = this.away;
    this.actor.set({ translation_x: x, translation_y: y, scale_x: 0.96, scale_y: 0.96 });
    const motion = stillMotion() ? { duration: 0 } : { spring: Spring.smooth };
    animateActor(this.actor, { opacity: 255, translation_x: 0, translation_y: 0, scale_x: 1, scale_y: 1, ...motion });
  }

  hide(): void {
    animateActor(this.actor, { opacity: 0, duration: Duration.quick, curve: Curve.decelerate });
  }

  show(): void {
    animateActor(this.actor, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
  }

  close(): void {
    const [x, y] = this.away;
    this.actor.reactive = false;
    animateActor(this.actor, { opacity: 0, translation_x: x, translation_y: y, duration: stillMotion() ? 0 : Duration.quick, curve: Curve.decelerate,
      onStopped: () => this.actor.destroy() });
  }
}
