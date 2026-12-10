import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { blurSurface, type GlassKind } from '../../../appearance/glass/kestrelGlass.js';
import { toggleStyleClass } from '../../../shared/widgets/styleClass.js';
import { CORNERS } from './sizes.js';
import type { Ground, Material, WidgetSize } from './types.js';

/**
 * The ground a widget sits on: a glass tile, nothing but a soft shadow under its text, a picture's rounded edge, or
 * paper. It keeps the widget's size; the content fills it.
 */
export class WidgetFrame {
  readonly actor: St.Widget;
  private backdrop: St.Widget | null = null;

  constructor(private readonly ground: Ground, size: WidgetSize, width: number, height: number, readonly content: Clutter.Actor,
    private readonly glassKind: GlassKind) {
    this.actor = new St.Widget({
      style_class: `kestrel-widget kestrel-widget-${ground} kestrel-widget-${size}`,
      layout_manager: new Clutter.BinLayout(),
      width, height,
    });
    content.x_expand = content.y_expand = true;
    this.actor.add_child(content);
  }

  set material(material: Material) {
    const glass = this.ground === 'tile' && material === 'glass';
    toggleStyleClass(this.actor, 'kestrel-widget-plain', this.ground === 'tile' && material === 'plain');
    if (glass === !!this.backdrop) return;
    if (!glass) {
      this.backdrop!.destroy();
      this.backdrop = null;
      return;
    }
    this.backdrop = new St.Widget({ style_class: 'kestrel-glass kestrel-widget-glass', x_expand: true, y_expand: true });
    blurSurface(this.backdrop, CORNERS, this.glassKind);
    this.actor.insert_child_below(this.backdrop, null);
  }

  set darkInk(dark: boolean) {
    toggleStyleClass(this.actor, 'kestrel-widget-dark-ink', dark);
  }
}
