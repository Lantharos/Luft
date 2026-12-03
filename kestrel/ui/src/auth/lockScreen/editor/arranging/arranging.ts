import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { Duration } from '../../../../shared/motion/motion.js';
import type { Monument } from '../../../monument/monument.js';
import type { LookSource } from '../../look/look.js';
import { moved, PARTS, type Part } from '../../look/places.js';
import { Guides } from './guides.js';

export interface ArrangedParts {
  readonly actor: St.Widget;
  readonly monument: Monument;
  readonly widgets: Clutter.Actor;
  readonly signIn: Clutter.Actor;
}

function instantly(actors: Clutter.Actor[], change: (actor: Clutter.Actor) => void): void {
  for (const actor of actors) {
    actor.save_easing_state();
    actor.set_easing_duration(0);
    change(actor);
    actor.restore_easing_state();
  }
}

/** Moving the clock, the widgets and the sign-in area by dragging them to one of the places guides show. */
export class Arranging {
  private readonly guides: Guides;
  private readonly moving: Record<Part, Clutter.Actor[]>;

  constructor(private readonly preview: ArrangedParts, private readonly look: LookSource) {
    const { time, date } = preview.monument.clock;
    this.moving = { clock: [time, date], widgets: [preview.widgets], signIn: [preview.signIn] };
    this.guides = new Guides(preview.actor, preview.monument.actor);
    for (const part of PARTS) {
      for (const actor of this.moving[part]) {
        actor.reactive = true;
        actor.set_easing_duration(Duration.standard);
        actor.set_easing_mode(Clutter.AnimationMode.EASE_OUT_CUBIC);
        this.draggable(part, actor);
      }
    }
  }

  private draggable(part: Part, handle: Clutter.Actor): void {
    const drag = new Clutter.PanGesture({ name: `Kestrel lock editor ${part}` });
    const offset = () => {
      const delta = drag.get_accumulated_delta_abs();
      const scale = this.preview.actor.scale_x;
      return [delta.get_x() / scale, delta.get_y() / scale];
    };
    const spot = () => this.preview.monument.layout.spotOf(part)!;
    drag.connect('notify::state', () => {
      if (drag.state !== Clutter.GestureState.RECOGNIZING) return;
      const { width, height } = spot();
      this.guides.show(this.preview.monument.layout.area, width, height, this.look.look.places[part]);
    });
    drag.connect('pan-update', () => {
      const [x, y] = offset();
      instantly(this.moving[part], actor => actor.set_translation(x, y, 0));
      const rect = spot();
      this.guides.nearest({ ...rect, x: rect.x + x, y: rect.y + y });
    });
    drag.connect('end', () => {
      const [x, y] = offset();
      const rect = spot();
      const place = this.guides.nearest({ ...rect, x: rect.x + x, y: rect.y + y });
      this.settle(part);
      const { look } = this.look;
      if (place !== look.places[part]) this.look.look = { ...look, places: moved(look.places, part, place) };
    });
    drag.connect('cancel', () => this.settle(part));
    handle.add_action(drag);
  }

  private settle(part: Part): void {
    this.guides.hide();
    for (const actor of this.moving[part]) actor.set_translation(0, 0, 0);
  }
}
