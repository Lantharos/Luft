import Atk from 'gi://Atk';
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import { accentColor, type Rgb } from '../../../appearance/color.js';

const STOPS = 12;
const KEY_STEP = 5;
const SCROLL_STEP = 4;
const KNOB_RING = 3;

const wrap = (hue: number) => ((hue % 360) + 360) % 360;

function roundedBar(cr: Cairo.Context, width: number, height: number): void {
  const radius = height / 2;
  cr.newSubPath();
  cr.arc(radius, radius, radius, Math.PI / 2, 3 * Math.PI / 2);
  cr.arc(width - radius, radius, radius, -Math.PI / 2, Math.PI / 2);
  cr.closePath();
}

const setRgb = (cr: Cairo.Context, [red, green, blue]: Rgb) => cr.setSourceRGB(red / 255, green / 255, blue / 255);

/** A strip of every accent the custom colour can take, dragged along to pick one. */
export class HueSlider extends St.DrawingArea {
  static {
    GObject.registerClass(this);
  }

  private hue = 0;
  private dragging = false;
  private readonly pan = new Clutter.PanGesture();

  constructor(private readonly chroma: number, private readonly picked: (hue: number) => void, accessibleName: string) {
    super({ name: 'kestrel-customise-hue', style_class: 'kestrel-customise-hue', reactive: true, can_focus: true, x_expand: true, accessible_name: accessibleName, accessible_role: Atk.Role.SLIDER });
    this.pan.set_begin_threshold(0);
    this.pan.connect('recognize', () => {
      this.dragging = true;
      this.follow();
    });
    this.pan.connect('end', () => (this.dragging = false));
    this.pan.connect('cancel', () => (this.dragging = false));
    this.pan.connect('pan-update', () => this.follow());
    this.add_action(this.pan);
    const scroll = new Clutter.ScrollController({ flags: Clutter.ScrollControllerFlags.DISCRETE | Clutter.ScrollControllerFlags.SCROLL_VERTICAL });
    scroll.connect('scroll', (_controller, _sprite, _source, _dx, dy) => this.choose(this.hue - Math.sign(dy) * SCROLL_STEP));
    this.add_action(scroll);
  }

  showHue(hue: number): void {
    if (this.dragging || Math.abs(wrap(hue) - this.hue) < 0.5) return;
    this.hue = wrap(hue);
    this.queue_repaint();
  }

  private follow(): void {
    const { x } = this.pan.get_centroid();
    const { width, height } = this;
    this.choose(Math.max(0, Math.min(1, (x - height / 2) / (width - height))) * 359);
  }

  private choose(hue: number): void {
    this.hue = wrap(hue);
    this.queue_repaint();
    this.picked(this.hue);
  }

  vfunc_key_press_event(event: Clutter.Event): boolean {
    const key = event.get_key_symbol();
    if (key !== Clutter.KEY_Left && key !== Clutter.KEY_Right) return super.vfunc_key_press_event(event);
    this.choose(this.hue + (key === Clutter.KEY_Right ? KEY_STEP : -KEY_STEP));
    return Clutter.EVENT_STOP;
  }

  vfunc_repaint(): void {
    const cr = this.get_context();
    const [width, height] = this.get_surface_size();
    const radius = height / 2;
    const strip = new Cairo.LinearGradient(radius, 0, width - radius, 0);
    for (let stop = 0; stop <= STOPS; stop++) {
      const [red, green, blue] = accentColor({ hue: stop * 360 / STOPS, chroma: this.chroma });
      strip.addColorStopRGB(stop / STOPS, red / 255, green / 255, blue / 255);
    }
    roundedBar(cr, width, height);
    cr.setSource(strip);
    cr.fill();
    const knob = radius + (this.hue / 359) * (width - height);
    cr.arc(knob, radius, radius - 1, 0, 2 * Math.PI);
    cr.setSourceRGB(1, 1, 1);
    cr.fill();
    cr.arc(knob, radius, radius - 1 - KNOB_RING, 0, 2 * Math.PI);
    setRgb(cr, accentColor({ hue: this.hue, chroma: this.chroma }));
    cr.fill();
    cr.$dispose();
  }
}
