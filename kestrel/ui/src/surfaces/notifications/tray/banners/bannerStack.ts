import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as KestrelUi from '../../../../kestrelUi.js';
import { collapse, CollapseLayout, grow } from '../../../../shared/motion/collapse.js';
import { animateActor, Curve, Duration, glide, Spring, stillMotion } from '../../../../shared/motion/motion.js';
import { isVertical, toward, type Edge } from '../../../../shared/layout/edge.js';

const SLIDE_DISTANCE = 48;

const settled = () => {};

export class BannerStack {
  readonly actor = new St.BoxLayout({
    name: 'notification-container',
    style_class: 'notification-stack',
    orientation: Clutter.Orientation.VERTICAL,
    reactive: true,
    track_hover: true,
    x_expand: true,
    y_expand: true,
    layout_manager: new CollapseLayout({ orientation: Clutter.Orientation.VERTICAL }),
  });

  private edgeValue: Edge = 'bottom';

  get edge(): Edge {
    return this.edgeValue;
  }

  get empty(): boolean {
    return this.actor.get_n_children() === 0;
  }

  anchor(): void {
    const { edge, target, align } = KestrelUi.taskbarAnchor('notifications');
    this.edgeValue = edge;
    const monitor = global.display.get_monitor_geometry(global.display.get_primary_monitor());
    const towardEnd = isVertical(edge) ? target > monitor.y + monitor.height / 2 : align >= 0;
    const near = (start: boolean) => start ? Clutter.ActorAlign.START : Clutter.ActorAlign.END;
    this.actor.x_align = isVertical(edge) ? near(edge === 'left') : near(!towardEnd);
    this.actor.y_align = isVertical(edge) ? near(!towardEnd) : near(edge === 'top');
  }

  add(banner: St.Widget, room: number, arrived: () => void): boolean {
    const first = this.empty;
    banner.visible = false;
    if (this.actor.y_align === Clutter.ActorAlign.START) this.actor.insert_child_at_index(banner, 0);
    else this.actor.add_child(banner);
    const width = banner.get_preferred_width(-1)[1];
    if (!first && this.height() + this.spacing() + banner.get_preferred_height(width)[1] > room) {
      banner.destroy();
      return false;
    }
    banner.visible = true;
    banner.set(toward(this.edgeValue, stillMotion() ? 0 : SLIDE_DISTANCE));
    grow(banner, width);
    this.arrive(banner, arrived);
    return true;
  }

  restore(banner: St.Widget, arrived: () => void): void {
    banner.remove_all_transitions();
    banner.reactive = true;
    grow(banner, banner.width);
    this.arrive(banner, arrived);
  }

  remove(banner: St.Widget, animate: boolean, removed: () => void): void {
    const done = () => {
      banner.destroy();
      removed();
    };
    if (!animate) {
      done();
      return;
    }
    banner.reactive = false;
    animateActor(banner, { opacity: 0, duration: Duration.quick, curve: Curve.accelerate });
    if (!stillMotion()) animateActor(banner, { translation_x: this.outside() * SLIDE_DISTANCE, spring: Spring.snappy });
    collapse(banner, settled, done);
  }

  private arrive(banner: St.Widget, arrived: () => void): void {
    glide(banner, { translation_x: 0, translation_y: 0, onStopped: arrived }, Spring.arrive);
  }

  private outside(): number {
    return this.actor.x_align === Clutter.ActorAlign.START ? -1 : 1;
  }

  private height(): number {
    return this.actor.get_preferred_height(-1)[1];
  }

  private spacing(): number {
    return (this.actor.layout_manager as Clutter.BoxLayout).spacing;
  }
}
