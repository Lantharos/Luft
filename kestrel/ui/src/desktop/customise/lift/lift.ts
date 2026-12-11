import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from '../../../core/main.js';
import { SharpShrink } from '../../../shared/display/sharpShrink.js';
import { animateActor, Spring, stillMotion } from '../../../shared/motion/motion.js';
import type { Monitor } from '../../panel/panel.js';
import { scaleFactor } from '../../widgets/core/sizes.js';
import type { Area } from '../toolbar.js';
import { HoleMask } from './holeMask.js';

export type BackgroundFactory = (container: Clutter.Actor, monitorIndex: number) => { destroy(): void };

const TOP = 24;
const CORNERS = 28;
const BLUR = 48;
const DIM = 0.7;
const EDGE = 2;
const SHARP = 'kestrel-lift-sharp';

/**
 * Lifts the whole desktop into a rounded frame while it's being customised, over a blurred copy of its wallpaper, and
 * keeps what's on `flat` at its real size so the tools stay sharp. `backdrop` covers everything around the frame, so
 * what goes between it and `flat` draws over the frame's edge.
 */
export class Lift {
  readonly backdrop = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  readonly flat = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  private readonly mat = new St.Widget({ opacity: 0 });
  private readonly hole = new HoleMask();
  private scale = 1;
  private sharpened: Clutter.Actor[] = [];

  constructor(private readonly uiGroup: Clutter.Actor, private readonly monitor: Monitor, createBackground: BackgroundFactory) {
    const { width, height } = global.stage;
    this.backdrop.set_size(width, height);
    this.flat.set_size(width, height);
    this.mat.set_size(width, height);
    const wallpaper = new Clutter.Actor({ x: monitor.x, y: monitor.y, width: monitor.width, height: monitor.height });
    const background = createBackground(wallpaper, monitor.index);
    wallpaper.add_effect(new Shell.BlurEffect({ mode: Shell.BlurMode.ACTOR, radius: BLUR, brightness: DIM }));
    this.mat.add_child(wallpaper);
    this.mat.add_effect(this.hole);
    this.backdrop.add_child(this.mat);
    const watching = uiGroup.connect('notify::scale-x', () => this.follow());
    this.backdrop.connect('destroy', () => {
      uiGroup.disconnect(watching);
      background.destroy();
    });
  }

  /**
   * Lifts the desktop so `room` pixels stay free under it. What's in `sharp` is shrunk
   * smoothly, so its text stays crisp.
   */
  raise(room: number, sharp: Clutter.Actor[]): void {
    this.unsharpen();
    this.sharpened = sharp;
    for (const actor of sharp) actor.add_effect_with_name(SHARP, new SharpShrink());
    const { x, y, width, height } = this.monitor;
    const top = TOP * scaleFactor();
    this.scale = 1 - (top + room) / height;
    const pivot = [(x + width / 2) / global.stage.width, (y + top / (1 - this.scale)) / global.stage.height] as const;
    this.uiGroup.set_pivot_point(...pivot);
    this.backdrop.set_pivot_point(...pivot);
    this.flat.set_pivot_point(...pivot);
    this.ease(this.scale, 255, () => {});
  }

  lower(done: () => void): void {
    this.ease(1, 0, () => {
      if (this.uiGroup.scale_x === 1) this.unsharpen();
      done();
    });
  }

  private unsharpen(): void {
    for (const actor of this.sharpened) actor.remove_effect_by_name(SHARP);
    this.sharpened = [];
  }

  /** Where a point on the screen lands on the lifted desktop. */
  toDesk(x: number, y: number): [number, number] {
    const [, deskX, deskY] = this.uiGroup.transform_stage_point(x, y);
    return [deskX, deskY];
  }

  /** Where an area of the desktop shows on the screen once it's lifted. */
  toScreen(area: Area): Area {
    return this.scaled(area, this.scale);
  }

  private ease(scale: number, opacity: number, done: () => void): void {
    const motion = stillMotion() ? { duration: 0 } : { spring: Spring.smooth };
    animateActor(this.uiGroup, { scale_x: scale, scale_y: scale, ...motion, onStopped: done });
    animateActor(this.mat, { opacity, ...motion });
  }

  private scaled({ x, y, width, height }: Area, scale: number): Area {
    const [pivotX, pivotY] = this.uiGroup.get_pivot_point();
    const [originX, originY] = [pivotX * global.stage.width, pivotY * global.stage.height];
    return { x: originX + (x - originX) * scale, y: originY + (y - originY) * scale, width: width * scale, height: height * scale };
  }

  private frame(scale: number): Area {
    return this.scaled(this.monitor, scale);
  }

  private follow(): void {
    const scale = this.uiGroup.scale_x;
    this.backdrop.set_scale(1 / scale, 1 / scale);
    this.flat.set_scale(1 / scale, 1 / scale);
    const lifted = this.scale < 1 ? Math.min(1, Math.max(0, (1 - scale) / (1 - this.scale))) : 0;
    const { x, y, width, height } = this.frame(scale);
    const edge = EDGE * lifted;
    this.hole.cut(global.stage.width, global.stage.height, { x: x + edge, y: y + edge, width: width - 2 * edge, height: height - 2 * edge }, CORNERS * scaleFactor() * lifted);
  }
}

/** Where an actor sits on the desktop, lifted or not. */
export function deskBox(actor: Clutter.Actor): Area {
  const [x, y] = actor.get_transformed_position();
  const [width, height] = actor.get_transformed_size();
  const uiGroup = Main.layoutManager.uiGroup;
  const [, left, top] = uiGroup.transform_stage_point(x, y);
  const [, right, bottom] = uiGroup.transform_stage_point(x + width, y + height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}
