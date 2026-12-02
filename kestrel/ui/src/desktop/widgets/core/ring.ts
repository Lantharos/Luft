import St from 'gi://St';

/** A ring filled from the top, `value` from 0 to 1, in the ring's own colour over a faint track of its text colour. */
export class Ring {
  readonly actor: St.DrawingArea;
  private value = 0;

  constructor(size: number, private readonly thickness: number, style = 'kestrel-widget-ring') {
    this.actor = new St.DrawingArea({ style_class: style, width: size, height: size });
    this.actor.connect('repaint', () => this.paint());
  }

  set fill(value: number) {
    const clamped = Math.min(1, Math.max(0, value));
    if (Math.abs(clamped - this.value) < 1e-3) return;
    this.value = clamped;
    this.actor.queue_repaint();
  }

  private paint(): void {
    const cr = this.actor.get_context();
    const [width, height] = this.actor.get_surface_size();
    const node = this.actor.get_theme_node();
    const track = node.get_foreground_color();
    const [, fill] = node.lookup_color('-kestrel-ring-color', false);
    const radius = (Math.min(width, height) - this.thickness) / 2;
    cr.setLineWidth(this.thickness);
    cr.setLineCap(1);
    cr.setSourceRGBA(track.red / 255, track.green / 255, track.blue / 255, 0.2);
    cr.arc(width / 2, height / 2, radius, 0, 2 * Math.PI);
    cr.stroke();
    if (this.value > 0) {
      cr.setSourceRGBA(fill.red / 255, fill.green / 255, fill.blue / 255, fill.alpha / 255);
      cr.arc(width / 2, height / 2, radius, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * this.value);
      cr.stroke();
    }
    cr.$dispose();
  }
}
