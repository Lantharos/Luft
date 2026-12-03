import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { Pace, type WidgetKind } from '../../../../desktop/widgets/index.js';
import { glide } from '../../../../shared/motion/motion.js';
import type { LockLook, LookSource } from '../../look/look.js';
import { lockKinds, lockKindsOf, lockWidget, roomFor } from '../../widgets.js';
import { choice, namedChoice, row } from './tiles.js';

export class WidgetsPage {
  readonly actor = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'kestrel-lock-page' });
  private readonly chosen = row([]);
  private readonly available = row([]);
  private readonly pace = new Pace();
  private listed: string | null = null;

  constructor(private readonly look: LookSource) {
    this.pace.set(true, false);
    this.actor.add_child(this.chosen);
    this.actor.add_child(this.available);
  }

  private change(widgets: readonly string[]): void {
    this.look.look = { ...this.look.look, widgets };
  }

  private choose(kinds: WidgetKind[]): void {
    this.chosen.destroy_all_children();
    kinds.forEach((kind, index) => {
      const button = choice(lockWidget(kind, this.pace, true));
      button.accessible_name = kind.name();
      button.connect('clicked', () => this.change(kinds.filter(other => other !== kind).map(other => other.id)));
      this.reorderable(button, kinds, index);
      this.chosen.add_child(button);
    });
  }

  private reorderable(button: St.Button, kinds: WidgetKind[], index: number): void {
    const drag = new Clutter.PanGesture();
    drag.connect('pan-update', () => (button.translation_x = drag.get_accumulated_delta().get_x()));
    drag.connect('end', () => {
      const x = drag.get_centroid_abs().x;
      const target = this.chosen.get_children().filter(other => other !== button && other.get_transformed_position()[0] + other.get_transformed_size()[0] / 2 < x).length;
      glide(button, { translation_x: 0 });
      if (target === index) return;
      const order = kinds.filter(kind => kind !== kinds[index]);
      order.splice(target, 0, kinds[index]);
      this.change(order.map(kind => kind.id));
    });
    drag.connect('cancel', () => glide(button, { translation_x: 0 }));
    button.add_action(drag);
  }

  private offer(look: LockLook): void {
    this.available.destroy_all_children();
    const room = roomFor(look.widgets);
    for (const kind of lockKinds().filter(kind => !look.widgets.includes(kind.id))) {
      const button = namedChoice(lockWidget(kind, this.pace, true), kind.name());
      button.reactive = room;
      button.opacity = room ? 255 : 110;
      button.connect('clicked', () => this.change([...look.widgets, kind.id]));
      this.available.add_child(button);
    }
  }

  sync(look: LockLook): void {
    const listed = look.widgets.join(' ');
    if (listed === this.listed) return;
    this.listed = listed;
    this.choose(lockKindsOf(look.widgets));
    this.offer(look);
  }

  destroy(): void {
    this.pace.set(false, false);
    this.actor.destroy();
  }
}
