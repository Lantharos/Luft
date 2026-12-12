import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { glide, stillMotion } from '../../../shared/motion/motion.js';
import type { WidgetCatalog } from '../catalog/catalog.js';
import type { Pace } from '../core/pace.js';
import { renderWidget, type RenderedWidget } from '../core/render.js';
import type { WidgetOptions } from '../core/types.js';
import type { Spot } from './arrange.js';
import type { Rect } from './grid.js';
import type { Placed } from './store.js';

export interface ShownWidget {
  placed: Placed;
  spot: Spot;
  rendered: RenderedWidget;
  key: string;
}

export interface LayerHost {
  paceOf(monitor: number): Pace;
  save(id: string, options: WidgetOptions): void;
  add(beside: string, kind: string, options: WidgetOptions): void;
  created(widget: ShownWidget): void;
}

const keyOf = (placed: Placed, { width, height }: Rect) => `${placed.kind}|${placed.size}|${width}x${height}|${JSON.stringify(placed.options)}`;

/** The widgets on every display, each drawn once and only drawn again when its kind or size on screen changes, or its options change from outside it. */
export class WidgetLayer {
  readonly actor = new St.Widget({ name: 'kestrel-desktop-widgets', layout_manager: new Clutter.FixedLayout() });
  private readonly shown = new Map<string, ShownWidget>();

  constructor(private readonly catalog: WidgetCatalog, private readonly host: LayerHost) {}

  get widgets(): ShownWidget[] {
    return [...this.shown.values()];
  }

  widget(id: string): ShownWidget | undefined {
    return this.shown.get(id);
  }

  idOf(actor: Clutter.Actor | null): string | null {
    for (let current = actor; current && current !== this.actor; current = current.get_parent())
      for (const [id, widget] of this.shown) if (widget.rendered.actor === current) return id;
    return null;
  }

  show(placed: readonly Placed[], spots: ReadonlyMap<string, Spot>): void {
    const wanted = new Set(placed.filter(widget => spots.has(widget.id)).map(widget => widget.id));
    for (const [id, widget] of this.shown) {
      if (wanted.has(id)) continue;
      widget.rendered.actor.destroy();
      this.shown.delete(id);
    }
    const animate = !stillMotion();
    for (const widget of placed) {
      if (!wanted.has(widget.id)) continue;
      const spot = spots.get(widget.id)!;
      const key = keyOf(widget, spot.rect);
      const existing = this.shown.get(widget.id);
      if (existing?.key === key && existing.spot.board.monitor === spot.board.monitor) {
        this.move(existing, spot, animate);
        existing.rendered.frame.material = widget.material;
        existing.placed = widget;
        continue;
      }
      existing?.rendered.actor.destroy();
      const kind = this.catalog.find(widget.kind)!;
      const rendered = renderWidget(kind, {
        size: widget.size, box: spot.rect, material: widget.material, options: widget.options, pace: this.host.paceOf(spot.board.monitor), onWallpaper: true,
        save: options => this.keep(widget.id, options),
        add: (kind, options) => this.host.add(widget.id, kind, options),
      });
      rendered.actor.reactive = true;
      rendered.actor.accessible_name = kind.name();
      rendered.actor.set_position(spot.rect.x, spot.rect.y);
      this.actor.add_child(rendered.actor);
      const shown = { placed: widget, spot, rendered, key };
      this.shown.set(widget.id, shown);
      this.host.created(shown);
    }
  }

  private keep(id: string, options: WidgetOptions): void {
    const shown = this.shown.get(id)!;
    shown.key = keyOf({ ...shown.placed, options }, shown.spot.rect);
    this.host.save(id, options);
  }

  private move(widget: ShownWidget, spot: Spot, animate: boolean): void {
    const actor = widget.rendered.actor;
    const [fromX, fromY] = [actor.x + actor.translation_x, actor.y + actor.translation_y];
    widget.spot = spot;
    if (fromX === spot.rect.x && fromY === spot.rect.y) return;
    actor.set_position(spot.rect.x, spot.rect.y);
    if (!animate) return;
    actor.set_translation(fromX - spot.rect.x, fromY - spot.rect.y, 0);
    glide(actor, { translation_x: 0, translation_y: 0 });
  }

  resize(width: number, height: number): void {
    this.actor.set_size(width, height);
  }

  destroy(): void {
    this.actor.destroy();
  }
}
