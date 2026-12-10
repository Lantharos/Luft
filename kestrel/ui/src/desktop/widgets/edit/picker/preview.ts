import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { SharpShrink } from '../../../../shared/display/sharpShrink.js';
import type { Pace } from '../../core/pace.js';
import { renderWidget } from '../../core/render.js';
import { pixelsOf, scaleFactor } from '../../core/sizes.js';
import type { Material, WidgetKind, WidgetSize } from '../../core/types.js';

const SMALLEST_SHRINK = 0.6;
const TALLEST = 210;

export interface PreviewHandlers {
  pressed(item: Preview, event: Clutter.Event): boolean;
}

/** A widget as the picker shows it: live, shrunk to fit the sheet, with its name under it. */
export class Preview {
  readonly actor: St.BoxLayout;
  readonly picture: St.Widget;

  constructor(readonly kind: WidgetKind, readonly size: WidgetSize, material: Material, pace: Pace, handlers: PreviewHandlers) {
    const { width, height } = pixelsOf(size);
    const shrink = Math.max(SMALLEST_SHRINK, Math.min(0.72, TALLEST * scaleFactor() / height));
    const rendered = renderWidget(kind, { size, material, options: {}, pace, preview: true });
    rendered.actor.set_scale(shrink, shrink);
    rendered.actor.add_effect(new SharpShrink());
    this.picture = new St.Widget({ style_class: 'kestrel-widgets-preview', width: Math.round(width * shrink), height: Math.round(height * shrink), reactive: true,
      track_hover: true, can_focus: true, accessible_name: kind.name(), accessible_role: 2 });
    this.picture.add_child(rendered.actor);
    this.picture.connect('captured-event', (_actor, event) => handlers.pressed(this, event));
    const name = new St.Label({ style_class: 'kestrel-widgets-preview-name', text: kind.name(), x_align: Clutter.ActorAlign.CENTER });
    this.actor = new St.BoxLayout({ style_class: 'kestrel-widgets-preview-item', orientation: Clutter.Orientation.VERTICAL, y_align: Clutter.ActorAlign.END });
    this.actor.add_child(this.picture);
    this.actor.add_child(name);
  }
}
