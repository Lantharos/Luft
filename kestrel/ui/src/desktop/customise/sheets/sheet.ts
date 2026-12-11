import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { styleSurface } from '../../../appearance/glass/kestrelGlass.js';
import { onPixels } from '../../../shared/display/graphics.js';
import { animateActor, Curve, Duration, Spring, stillMotion } from '../../../shared/motion/motion.js';
import { scaleFactor } from '../../widgets/core/sizes.js';
import type { Area } from '../toolbar.js';

const WIDTH = 720;
const HEIGHT = 0.82;
const RISE = 16;

interface Shape {
  header?: Clutter.Actor;
  sync?: () => void;
  /** Whether it's only as tall as what it holds, for a few options rather than a library. */
  fitted?: boolean;
}

/** A larger glass over the editor for everything there's to choose from, such as every font or wallpaper. */
export class Sheet {
  readonly actor = new St.BoxLayout({ name: 'kestrel-customise-sheet', style_class: 'kestrel-customise-sheet', orientation: Clutter.Orientation.VERTICAL, reactive: true, opacity: 0 });
  readonly scroll = new St.ScrollView({ style_class: 'kestrel-customise-sheet-scroll', hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, overlay_scrollbars: true, y_expand: true });
  readonly sync: () => void;
  private readonly fitted: boolean;

  constructor(title: string, content: St.BoxLayout, { header, sync = () => {}, fitted = false }: Shape = {}) {
    this.sync = sync;
    this.fitted = fitted;
    styleSurface(this.actor, 26);
    const top = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-top' });
    top.add_child(new St.Label({ style_class: 'kestrel-customise-sheet-title', text: title, x_expand: true, y_align: Clutter.ActorAlign.CENTER }));
    if (header) top.add_child(header);
    this.actor.add_child(top);
    this.scroll.set_child(content);
    this.actor.add_child(this.scroll);
  }

  place(room: Area): void {
    const width = Math.min(room.width, WIDTH * scaleFactor());
    const tallest = room.height * HEIGHT;
    if (this.fitted) this.actor.height = -1;
    const height = Math.round(this.fitted ? Math.min(this.actor.get_preferred_height(width)[1], tallest) : tallest);
    this.actor.set_size(Math.round(width), height);
    this.actor.set_position(onPixels(this.actor, room.x + (room.width - width) / 2), onPixels(this.actor, room.y + (room.height - height) / 2));
  }

  open(): void {
    this.actor.translation_y = RISE * scaleFactor();
    const motion = stillMotion() ? { duration: 0 } : { spring: Spring.smooth };
    animateActor(this.actor, { opacity: 255, translation_y: 0, ...motion });
  }

  close(): void {
    this.actor.reactive = false;
    animateActor(this.actor, { opacity: 0, translation_y: RISE * scaleFactor(), duration: stillMotion() ? 0 : Duration.quick, curve: Curve.decelerate,
      onStopped: () => this.actor.destroy() });
  }
}
