import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

/**
 * Lays its child out at its natural size and shrinks it as a whole to the width it gets, so a clock or a number is
 * never cut off: it gets smaller instead.
 */
export class Fit extends St.Widget {
  static {
    GObject.registerClass(this);
  }

  constructor(private readonly held: Clutter.Actor, private readonly align = Clutter.ActorAlign.START) {
    super();
    this.add_child(held);
  }

  private natural(): [number, number] {
    const [, width] = this.held.get_preferred_width(-1);
    const [, height] = this.held.get_preferred_height(width);
    return [width, height];
  }

  private shrinkFor(width: number): number {
    const [natural] = this.natural();
    return width >= 0 && natural > width ? width / natural : 1;
  }

  vfunc_get_preferred_width(_forHeight: number): [number, number] {
    return [0, this.natural()[0]];
  }

  vfunc_get_preferred_height(forWidth: number): [number, number] {
    const height = this.natural()[1] * this.shrinkFor(forWidth);
    return [height, height];
  }

  vfunc_allocate(box: Clutter.ActorBox): void {
    this.set_allocation(box);
    const [width, height] = box.get_size();
    const [naturalWidth, naturalHeight] = this.natural();
    const shrink = this.shrinkFor(width);
    const room = width - naturalWidth * shrink;
    const x = this.align === Clutter.ActorAlign.END ? room : this.align === Clutter.ActorAlign.CENTER ? room / 2 : 0;
    const y = (height - naturalHeight * shrink) / 2;
    this.held.allocate(new Clutter.ActorBox({ x1: x, y1: y, x2: x + naturalWidth, y2: y + naturalHeight }));
    this.held.set_pivot_point(0, 0);
    this.held.set_scale(shrink, shrink);
  }
}
