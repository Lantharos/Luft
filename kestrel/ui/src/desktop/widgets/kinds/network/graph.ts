import St from 'gi://St';

import type { Traffic } from './traffic.js';

const SAMPLES = 40;

/** The last samples of traffic: what comes down as a filled line in the graph's colour, what goes up as a faint line. */
export class TrafficGraph {
  readonly actor = new St.DrawingArea({ style_class: 'kestrel-widget-graph', x_expand: true, y_expand: true });
  private traffic: Traffic = { down: [], up: [], today: null };

  constructor() {
    this.actor.connect('repaint', () => this.paint());
  }

  show(traffic: Traffic): void {
    if (traffic.down === this.traffic.down && traffic.up === this.traffic.up) return;
    this.traffic = traffic;
    this.actor.queue_repaint();
  }

  private paint(): void {
    const cr = this.actor.get_context();
    const [width, height] = this.actor.get_surface_size();
    const node = this.actor.get_theme_node();
    const ink = node.get_foreground_color();
    const [, tint] = node.lookup_color('-kestrel-ring-color', false);
    const { down, up } = this.traffic;
    const peak = Math.max(1, ...down, ...up);
    const line = width > 0 ? 2 * height / 64 : 0;
    const x = (index: number, count: number) => (index + SAMPLES - count) / (SAMPLES - 1) * width;
    const y = (value: number) => height - line - value / peak * (height - 2 * line);
    const trace = (samples: readonly number[]) => {
      cr.moveTo(x(0, samples.length), y(samples[0]));
      samples.forEach((value, index) => cr.lineTo(x(index, samples.length), y(value)));
    };
    cr.setLineWidth(Math.max(1.5, line));
    cr.setLineJoin(1);
    cr.setLineCap(1);
    if (down.length > 1) {
      trace(down);
      cr.lineTo(width, height);
      cr.lineTo(x(0, down.length), height);
      cr.closePath();
      cr.setSourceRGBA(tint.red / 255, tint.green / 255, tint.blue / 255, 0.22);
      cr.fill();
      trace(down);
      cr.setSourceRGBA(tint.red / 255, tint.green / 255, tint.blue / 255, 1);
      cr.stroke();
    }
    if (up.length > 1) {
      trace(up);
      cr.setSourceRGBA(ink.red / 255, ink.green / 255, ink.blue / 255, 0.55);
      cr.stroke();
    }
    cr.$dispose();
  }
}
