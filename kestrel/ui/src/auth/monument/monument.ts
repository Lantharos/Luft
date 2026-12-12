import Clutter from 'gi://Clutter';
import St from 'gi://St';

import type { Rgb } from '../../appearance/color.js';
import { MonitorConstraint } from '../../core/stage/layout.js';
import { isDark } from '../../shared/display/scheme.js';
import { clockColor } from '../lockScreen/look/clockColor.js';
import type { LockLook } from '../lockScreen/look/look.js';
import type { Part } from '../lockScreen/look/places.js';
import { MonumentClock } from './clock.js';
import { FACES } from './faces.js';
import { MonumentLayout } from './layout.js';

interface MonumentOptions {
  auth?: Clutter.Actor;
  side?: Clutter.Actor;
  controls?: Clutter.Actor;
  widgets?: Clutter.Actor;
  placement?: Clutter.Constraint;
  signInShown?: boolean;
}

export class Monument {
  readonly actor: St.Widget;
  readonly clock = new MonumentClock();
  readonly layout: MonumentLayout;

  constructor({ auth = new Clutter.Actor(), side = new Clutter.Actor(), controls = new Clutter.Actor(), widgets = new Clutter.Actor(), placement = new MonitorConstraint({ primary: true }), signInShown = false }: MonumentOptions = {}) {
    this.actor = new St.Widget({ name: 'kestrel-monument', constraints: placement });
    const { time, date } = this.clock;
    this.layout = new MonumentLayout({ time, date, widgets, auth, side, controls, widestTimes: () => this.clock.widestTimes, signInShown });
    for (const part of [time, date, widgets, side, auth, controls]) this.actor.add_child(part);
    this.actor.layout_manager = this.layout;
  }

  paint(look: LockLook, samples: Rgb[]): void {
    const face = FACES[look.clock];
    this.clock.face = face;
    this.layout.paint(face, clockColor(look, samples, isDark()), look.date === 'below', look.places, look.clockSize);
  }

  /** Shows `actor` around `part`, moving with it. */
  outline(part: Part, actor: Clutter.Actor, outset: number): void {
    this.actor.add_child(actor);
    this.layout.outline(part, actor, outset);
  }

  set keyboardHeight(height: number) {
    this.layout.keyboardHeight = height;
  }
}
