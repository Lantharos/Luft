import St from 'gi://St';

import { spotNear, spotTargets, type IslandBox, type Spot } from '../../../../../../../packages/web/ui/src/taskbar/arrangement/index';
import { rightToLeft } from '../../../../shared/layout/edge.js';
import type { Monitor } from '../../../panel/panel.js';
import type { TaskbarLayout } from '../../../panel/preferences/taskbarPreferences.js';

const LENGTH_IN_BUTTONS = 3;
const REACH = 220;

export function spotsOn(monitor: Monitor, screen: TaskbarLayout): IslandBox[] {
  const { thickness, margin } = screen.metrics;
  const frame = { width: monitor.width, height: monitor.height, thickness, margin, rightToLeft: rightToLeft() };
  return spotTargets(frame, thickness * LENGTH_IN_BUTTONS).map(target => ({ ...target, x: target.x + monitor.x, y: target.y + monitor.y }));
}

export class SpotTargets {
  readonly actor = new St.Widget({ name: 'kestrel-arrange-targets', opacity: 0 });
  readonly targets: IslandBox[];
  private readonly shapes = new Map<Spot, St.Widget>();
  private lit: Spot | null = null;

  constructor(monitor: Monitor, screen: TaskbarLayout) {
    this.targets = spotsOn(monitor, screen);
    for (const target of this.targets) {
      const shape = new St.Widget({
        name: `kestrel-arrange-target-${target.spot}`, style_class: 'kestrel-arrange-target',
        x: target.x, y: target.y, width: target.width, height: target.height,
        style: `border-radius: ${Math.min(target.width, target.height) / 2}px;`,
      });
      this.actor.add_child(shape);
      this.shapes.set(target.spot, shape);
    }
  }

  spotNear(x: number, y: number): Spot | null {
    return spotNear(this.targets, x, y, REACH);
  }

  light(spot: Spot | null): void {
    if (spot === this.lit) return;
    for (const [name, lit] of [[this.lit, false], [spot, true]] as const) {
      const shape = name && this.shapes.get(name);
      if (!shape) continue;
      if (lit) shape.add_style_pseudo_class('hover');
      else shape.remove_style_pseudo_class('hover');
    }
    this.lit = spot;
  }
}
