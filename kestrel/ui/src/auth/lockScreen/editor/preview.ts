import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import St from 'gi://St';

import type { Monitor } from '../../../core/stage/layout.js';
import { Monument } from '../../monument/monument.js';
import { LockBackdrop } from '../backdrop.js';
import { CLOCK_FACES, type LookSource } from '../look/look.js';
import { LockWidgets } from '../widgets.js';
import { RoundedClip } from './roundedClip.js';
import { alignStandIn, signInStandIn } from './arranging/signInStandIn.js';
import { alignment } from '../look/places.js';

const CORNER_RADIUS = 28;

export class LockPreview {
  readonly actor: St.Widget;
  readonly signIn = signInStandIn();
  private readonly lockWidgets = new LockWidgets();
  private readonly backdrop: LockBackdrop;
  readonly monument: Monument;
  private readonly clip = new RoundedClip({ enabled: false });
  private readonly unwatch: () => void;

  constructor(private readonly look: LookSource, monitor: Monitor) {
    this.actor = new St.Widget({ x: monitor.x, y: monitor.y, width: monitor.width, height: monitor.height, pivot_point: new Graphene.Point({ x: 0.5, y: 0 }) });
    this.backdrop = new LockBackdrop({ primaryOnly: true, look, loaded: () => this.repaint() });
    this.backdrop.actor.set_position(-monitor.x, -monitor.y);
    this.actor.add_child(this.backdrop.actor);

    this.monument = new Monument({ widgets: this.lockWidgets.actor, auth: this.signIn, signInShown: true, placement: new Clutter.BindConstraint({ source: this.actor, coordinate: Clutter.BindCoordinate.SIZE }) });
    this.actor.add_child(this.monument.actor);

    const { time } = this.monument.clock;
    const tap = new Clutter.ClickGesture();
    tap.connect('recognize', () => this.cycleFace());
    time.add_action(tap);

    this.actor.add_effect(this.clip);
    this.actor.connect('notify::scale-x', () => this.shape());
    this.unwatch = look.watch(() => this.repaint());
    this.actor.connect('destroy', () => this.unwatch());
    this.repaint();
  }

  get widgets(): Clutter.Actor {
    return this.lockWidgets.actor;
  }

  private cycleFace(): void {
    const { look } = this.look;
    this.look.look = { ...look, clock: CLOCK_FACES[(CLOCK_FACES.indexOf(look.clock) + 1) % CLOCK_FACES.length] };
  }

  private repaint(): void {
    alignStandIn(this.signIn, alignment(this.look.look.places.signIn));
    this.lockWidgets.show(this.look.look.widgets);
    this.monument.paint(this.look.look, this.backdrop.samples);
  }

  private shape(): void {
    const scale = this.actor.scale_x;
    this.clip.enabled = scale < 1;
    this.clip.shape(this.actor.width, this.actor.height, CORNER_RADIUS / scale);
  }
}
