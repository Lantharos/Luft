import Clutter from 'gi://Clutter';
import St from 'gi://St';

import type { LookSource } from '../../look/look.js';

const SMALLEST = 0.3;

/** A knob centred on the bottom end corner of the clock's outline, which grows or shrinks the clock as it's dragged. */
export class SizeKnob {
  readonly actor = new St.Button({ style_class: 'kestrel-widgets-knob kestrel-lock-size-knob', reactive: true,
    x_expand: true, y_expand: true, x_align: Clutter.ActorAlign.END, y_align: Clutter.ActorAlign.END,
    child: new St.Icon({ icon_name: 'view-fullscreen-symbolic', style_class: 'kestrel-widgets-knob-icon' }) });

  constructor(private readonly look: LookSource, scale: () => number, clockHeight: () => number) {
    this.actor.connect('notify::size', () => this.actor.set_translation(this.actor.width / 2, this.actor.height / 2, 0));
    this.actor.set_cursor_type(Clutter.CursorType.NWSE_RESIZE);
    const drag = new Clutter.PanGesture({ name: 'Kestrel lock editor clock size' });
    let start = { size: 1, height: 1 };
    drag.connect('notify::state', () => {
      if (drag.state === Clutter.GestureState.RECOGNIZING) start = { size: look.look.clockSize, height: clockHeight() };
    });
    drag.connect('pan-update', () => {
      const grown = drag.get_accumulated_delta_abs().get_y() / scale();
      const size = Math.min(1, Math.max(SMALLEST, start.size * (start.height + grown) / start.height));
      if (size !== this.look.look.clockSize) this.look.look = { ...this.look.look, clockSize: size };
    });
    this.actor.add_action(drag);
  }
}
