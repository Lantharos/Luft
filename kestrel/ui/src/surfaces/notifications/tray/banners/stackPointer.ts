import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import type St from 'gi://St';

const HIDE_TIMEOUT = 200;
const LONGER_HIDE_TIMEOUT = 600;

const MOUSE_LEFT_ACTOR_THRESHOLD = 20;

export class StackPointer {
  hovered = false;
  private useLongerLeftTimeout = false;
  private leftTimeoutId = 0;
  private leftX = -1;
  private leftY = -1;
  private shownX = -1;
  private shownY = -1;

  constructor(private readonly actor: St.Widget, private readonly entered: () => void, private readonly left: () => void) {
    actor.connect('notify::hover', () => this.onHoverChanged());
  }

  get lingering(): boolean {
    return this.useLongerLeftTimeout && !this.leftTimeoutId;
  }

  shownAt(x: number, y: number): void {
    this.shownX = x;
    this.shownY = y;
  }

  reset(): void {
    this.useLongerLeftTimeout = false;
    if (!this.leftTimeoutId) return;
    GLib.source_remove(this.leftTimeoutId);
    this.leftTimeoutId = 0;
    this.leftX = -1;
    this.leftY = -1;
  }

  private onHoverChanged(): void {
    if (this.actor.hover === this.hovered) return;

    this.hovered = this.actor.hover;
    if (this.hovered) {
      this.reset();

      if (this.shownX >= 0) {
        const actorAtShownPosition = global.stage.get_actor_at_pos(Clutter.PickMode.ALL, this.shownX, this.shownY);
        this.shownX = -1;
        this.shownY = -1;
        if (this.actor.contains(actorAtShownPosition)) {
          this.useLongerLeftTimeout = true;
          return;
        }
      }

      this.entered();
      return;
    }

    [this.leftX, this.leftY] = global.get_pointer();
    this.scheduleLeftTimeout(this.useLongerLeftTimeout ? LONGER_HIDE_TIMEOUT : HIDE_TIMEOUT);
  }

  private scheduleLeftTimeout(timeout: number): void {
    this.leftTimeoutId = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, timeout, () => this.onLeftTimeout());
  }

  private onLeftTimeout(): void {
    const [x, y] = global.get_pointer();
    if (this.leftX > -1 &&
      Math.abs(y - this.leftY) < MOUSE_LEFT_ACTOR_THRESHOLD &&
      Math.abs(x - this.leftX) < MOUSE_LEFT_ACTOR_THRESHOLD) {
      this.leftX = -1;
      this.scheduleLeftTimeout(LONGER_HIDE_TIMEOUT);
      return;
    }
    this.leftTimeoutId = 0;
    this.useLongerLeftTimeout = false;
    this.left();
  }
}
