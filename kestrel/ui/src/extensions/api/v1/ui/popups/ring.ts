import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { Ring } from '../../../../../desktop/widgets/core/ring.js';
import { resolveIcon } from '../../desktop/icons.js';
import type { RingView } from '../../types.js';
import type { Control, ControlHost } from './controls.js';

const SIZE = 48;
const THICKNESS = 5;

export function ringControl(node: RingView, host: ControlHost): Control<RingView> {
  const holder = new St.Widget({ layout_manager: new Clutter.BinLayout(), x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
  let ring: Ring | null = null;
  let drawn = { size: 0, thickness: 0 };
  const icon = new St.Icon({ x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
  const text = new St.Label({ style_class: 'kestrel-extension-ring-text', x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
  holder.add_child(icon);
  holder.add_child(text);
  const update = (next: RingView) => {
    const size = Math.round(next.size ?? SIZE);
    const thickness = next.thickness ?? THICKNESS;
    if (!ring || drawn.size !== size || drawn.thickness !== thickness) {
      ring?.actor.destroy();
      ring = new Ring(size, thickness, 'kestrel-extension-ring-view');
      holder.insert_child_at_index(ring.actor, 0);
      drawn = { size, thickness };
    }
    ring.fill = next.value;
    icon.visible = !!next.icon;
    if (next.icon) icon.gicon = resolveIcon(host.extensionPath, next.icon);
    icon.icon_size = Math.round(size * 0.4);
    text.visible = !next.icon && !!next.text;
    text.text = next.text ?? '';
    holder.accessible_name = next.text ?? '';
  };
  update(node);
  return { actor: holder, update };
}
