import St from 'gi://St';

export interface Share { part: number; colour: number; }

/** A bar split into what takes how much of it, each part in one of the bar's colours, over a faint track of its text colour. */
export class Shares {
  readonly actor = new St.DrawingArea({ style_class: 'kestrel-widget-shares', x_expand: true });
  private parts: readonly Share[] = [];

  constructor() {
    this.actor.connect('repaint', () => this.paint());
  }

  /** Each part's share of the whole, from 0 to 1, and which of the bar's colours it takes. */
  set shares(parts: readonly Share[]) {
    if (parts.length === this.parts.length && parts.every(({ part, colour }, index) => colour === this.parts[index].colour && Math.abs(part - this.parts[index].part) < 1e-3))
      return;
    this.parts = parts;
    this.actor.queue_repaint();
  }

  private paint(): void {
    const cr = this.actor.get_context();
    const [width, height] = this.actor.get_surface_size();
    const node = this.actor.get_theme_node();
    const track = node.get_foreground_color();
    const radius = height / 2;
    cr.arc(radius, radius, radius, Math.PI / 2, 3 * Math.PI / 2);
    cr.arc(width - radius, radius, radius, -Math.PI / 2, Math.PI / 2);
    cr.closePath();
    cr.clip();
    cr.setSourceRGBA(track.red / 255, track.green / 255, track.blue / 255, 0.2);
    cr.paint();
    let x = 0;
    for (const { part, colour } of this.parts) {
      const [, ink] = node.lookup_color(`-kestrel-share-${colour}`, false);
      cr.setSourceRGBA(ink.red / 255, ink.green / 255, ink.blue / 255, ink.alpha / 255);
      cr.rectangle(x, 0, part * width, height);
      cr.fill();
      x += part * width;
    }
    cr.$dispose();
  }
}
