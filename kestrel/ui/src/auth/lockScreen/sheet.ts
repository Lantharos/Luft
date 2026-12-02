import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from '../../core/main.js';
import { reducedMotion, Spring } from '../../shared/motion/motion.js';

const EDGE_RADIUS = 1;

interface GlassSheetOptions {
  glass: Clutter.Actor;
  riders?: Clutter.Actor[];
}

export class GlassSheet {
  private readonly glass: Clutter.Actor;
  private readonly parts: Clutter.Actor[];
  private readonly adjustment: St.Adjustment;
  private edges: St.Widget[] = [];

  constructor({ glass, riders = [] }: GlassSheetOptions) {
    this.glass = glass;
    this.parts = [glass, ...riders];
    this.adjustment = new St.Adjustment({ actor: glass, lower: 0, upper: 1, page_size: 0, value: 0 });
    this.adjustment.connect('notify::value', () => this.show(this.adjustment.value));
    glass.connect('destroy', () => this.adjustment.remove_transition('value'));
  }

  get progress(): number {
    return this.adjustment.value;
  }

  follow(progress: number): void {
    this.adjustment.remove_transition('value');
    this.adjustment.value = progress;
  }

  slide(away: boolean, onStopped: (finished: boolean) => void = () => {}): void {
    const target = away ? 1 : 0;
    if (reducedMotion()) {
      this.follow(target);
      onStopped(true);
      return;
    }
    this.adjustment.ease(target, { spring: Spring.smooth, onStopped });
  }

  private show(progress: number): void {
    const lift = -progress * global.stage.height;
    for (const part of this.parts) part.translation_y = lift;
    this.lightEdges(progress > 0 && progress < 1);
  }

  private lightEdges(lit: boolean): void {
    if (lit === this.edges.length > 0) return;
    for (const edge of this.edges) edge.destroy();
    this.edges = lit ? Main.layoutManager.monitors.map(({ x, y, width, height }) => {
      const edge = new St.Widget({ x, y, width, height });
      edge.add_effect(new Shell.BlurEffect({ mode: Shell.BlurMode.BACKGROUND, style: Shell.BlurStyle.RINA, radius: EDGE_RADIUS, frost: 0 }));
      this.glass.add_child(edge);
      return edge;
    }) : [];
  }
}
