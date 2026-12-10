import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { styleSurface } from '../../appearance/glass/kestrelGlass.js';
import { t } from '../../shared/i18n/index.js';
import { animateActor, Curve, Duration } from '../../shared/motion/motion.js';
import type { PanelSet } from '../panel/panels.js';
import { scaleFactor } from '../widgets/core/sizes.js';

const RING_OUTSET = 5;
const HINT_OFFSET = { x: 14, y: 18 };

export type Hovered = 'taskbar' | 'wallpaper' | null;

const HINTS: Record<NonNullable<Hovered>, [string, string]> = {
  wallpaper: ['preferences-desktop-wallpaper-symbolic', 'customise-wallpaper-hint'],
  taskbar: ['list-drag-handle-symbolic', 'customise-taskbar-hint'],
};

/** Shows what can be changed while customising: rings around the taskbar, and a hint beside the pointer saying what a click or drag does. */
export class Hints {
  readonly actor = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  private readonly rings = new St.Widget({ layout_manager: new Clutter.FixedLayout(), opacity: 0 });
  private readonly hint = new St.BoxLayout({ name: 'kestrel-customise-hint', style_class: 'kestrel-customise-hint', opacity: 0, visible: false });
  private readonly icon = new St.Icon({ style_class: 'kestrel-customise-hint-icon', y_align: Clutter.ActorAlign.CENTER });
  private readonly label = new St.Label({ y_align: Clutter.ActorAlign.CENTER });
  private hovered: Hovered = null;
  private selected = false;

  constructor(private readonly panels: PanelSet) {
    styleSurface(this.hint, 999);
    this.hint.add_child(this.icon);
    this.hint.add_child(this.label);
    this.actor.add_child(this.rings);
    this.actor.add_child(this.hint);
  }

  place(): void {
    this.rings.destroy_all_children();
    const outset = RING_OUTSET * scaleFactor();
    for (const island of this.panels.primary.islandSet.islands) {
      if (!island.actor.mapped) continue;
      const [x, y] = island.actor.get_transformed_position();
      const [width, height] = island.actor.get_transformed_size();
      const radius = island.actor.get_theme_node().get_border_radius(St.Corner.TOPLEFT) / scaleFactor() + RING_OUTSET;
      const ring = new St.Widget({ style_class: 'kestrel-edit-ring', x: x - outset, y: y - outset, width: width + 2 * outset, height: height + 2 * outset, style: `border-radius: ${radius}px;` });
      if (this.selected) ring.add_style_pseudo_class('checked');
      this.rings.add_child(ring);
    }
  }

  select(selected: boolean): void {
    this.selected = selected;
    for (const ring of this.rings.get_children() as St.Widget[]) {
      if (selected) ring.add_style_pseudo_class('checked');
      else ring.remove_style_pseudo_class('checked');
    }
    this.light();
  }

  hover(hovered: Hovered, x: number, y: number): void {
    if (hovered) this.follow(x, y);
    if (hovered === this.hovered) return;
    this.hovered = hovered;
    if (hovered) {
      const [icon, text] = HINTS[hovered];
      this.icon.icon_name = icon;
      this.label.text = t(text);
      this.hint.show();
      this.follow(x, y);
    }
    animateActor(this.hint, { opacity: hovered ? 255 : 0, duration: Duration.quick, curve: Curve.decelerate,
      onStopped: () => (this.hint.visible = !!this.hovered) });
    this.light();
  }

  private follow(x: number, y: number): void {
    const scale = scaleFactor();
    const [, width] = this.hint.get_preferred_width(-1);
    const [, height] = this.hint.get_preferred_height(width);
    const [offsetX, offsetY] = [HINT_OFFSET.x * scale, HINT_OFFSET.y * scale];
    const left = x + offsetX + width > global.stage.width ? x - offsetX - width : x + offsetX;
    const top = y + offsetY + height > global.stage.height ? y - offsetY - height : y + offsetY;
    this.hint.set_position(Math.round(left), Math.round(top));
  }

  /** Lights the taskbar's rings for a moment, so it's clear the taskbar can be picked up. */
  greet(): void {
    animateActor(this.rings, { opacity: 255, delay: Duration.moderate, duration: Duration.moderate, curve: Curve.decelerate, onStopped: () => this.light() });
  }

  private light(): void {
    animateActor(this.rings, { opacity: this.selected || this.hovered === 'taskbar' ? 255 : 0, duration: Duration.slow, curve: Curve.gentle });
  }
}
