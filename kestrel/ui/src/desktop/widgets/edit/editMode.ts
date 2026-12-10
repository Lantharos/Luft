import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import { animateActor, Curve, Duration, Spring, stillMotion } from '../../../shared/motion/motion.js';
import type { WidgetCatalog } from '../catalog/catalog.js';
import { scaleFactor } from '../core/sizes.js';
import type { Material, WidgetSize } from '../core/types.js';
import { newId } from '../desktop/ids.js';
import type { Board, Rect } from '../desktop/grid.js';
import type { ShownWidget, WidgetLayer } from '../desktop/layer.js';
import type { WidgetStore } from '../desktop/store.js';
import { Dragging } from './dragging.js';
import { DropOutline, gridDots } from './outline.js';
import { Picker } from './picker/picker.js';
import { landing } from './placing.js';
import { segmented } from './segmented.js';

export interface EditHost {
  readonly parent: Clutter.Actor;
  openOptions(id: string): void;
  pickerArea(): Rect;
  done(): void;
}

const BUTTON_INSET = 14;
const RISE = 24;

/**
 * Editing widgets while customising the desktop: the desktop shows its grid, each widget gets a remove button and a
 * corner to resize it by, and the sheet of every kind of widget opens when asked for.
 */
export class EditMode {
  readonly overlay = new St.Widget({ name: 'kestrel-widgets-editing', layout_manager: new Clutter.FixedLayout(), reactive: true, opacity: 0 });
  private readonly shade = new St.Widget({ style_class: 'kestrel-widgets-shade' });
  private readonly handles = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  private readonly outline = new DropOutline();
  private readonly dragging: Dragging;
  private readonly catalog: WidgetCatalog;
  private picker: Picker | null = null;
  private dots: St.DrawingArea | null = null;
  private readonly home: { parent: Clutter.Actor; below: Clutter.Actor | null };

  constructor(private boards: Board[], private readonly layer: WidgetLayer, private readonly store: WidgetStore, catalog: WidgetCatalog, private readonly host: EditHost) {
    this.catalog = catalog;
    const parent = layer.actor.get_parent()!;
    this.home = { parent, below: layer.actor.get_previous_sibling() };
    this.overlay.set_size(global.stage.width, global.stage.height);
    this.shade.set_size(global.stage.width, global.stage.height);
    parent.remove_child(layer.actor);
    for (const child of [this.shade, layer.actor, this.handles, this.outline.actor]) this.overlay.add_child(child);
    this.dragging = new Dragging(this.overlay, layer, this.outline, {
      boards: () => this.boards,
      moved: (id, target) => store.update(id, { display: target.board.display, column: target.cell.column, row: target.cell.row, size: target.size }),
      clicked: id => host.openOptions(id),
      kindOf: id => catalog.find(layer.widget(id)!.placed.kind)!,
    });
    host.parent.insert_child_at_index(this.overlay, 0);
    this.layout(boards, layer.widgets);
    animateActor(this.overlay, { opacity: 255, duration: stillMotion() ? 0 : Duration.moderate, curve: Curve.decelerate });
  }

  get picking(): boolean {
    return !!this.picker;
  }

  contains(actor: Clutter.Actor): boolean {
    return this.handles.contains(actor) || this.layer.actor.contains(actor) || !!this.picker?.actor.contains(actor);
  }

  togglePicker(): void {
    if (this.picker) {
      this.closePicker();
      return;
    }
    const look = segmented<Material>([{ value: 'glass', label: t('widgets-look-glass') }, { value: 'plain', label: t('widgets-look-plain') }], this.store.look,
      material => (this.store.look = material));
    this.picker = new Picker(this.catalog, this.store.look, look, {
      add: (kind, size) => this.addFirstFree(kind, size),
      dropAt: (kind, size, x, y) => this.addAt(kind, size, x, y),
      showDrop: (size, x, y) => this.outline.show(x === null ? null : this.landingAt(size, x, y!)?.rect ?? null),
    });
    this.overlay.add_child(this.picker.actor);
    this.picker.place(this.host.pickerArea(), this.store.look);
    this.picker.focus();
    this.picker.actor.opacity = 0;
    this.picker.actor.translation_y = RISE * scaleFactor();
    animateActor(this.picker.actor, { opacity: 255, translation_y: 0, spring: Spring.smooth });
  }

  closePicker(): void {
    const picker = this.picker;
    if (!picker) return;
    this.picker = null;
    this.outline.show(null);
    animateActor(picker.actor, { opacity: 0, translation_y: RISE * scaleFactor(), duration: Duration.quick, curve: Curve.decelerate, onStopped: () => picker.actor.destroy() });
  }

  layout(boards: Board[], widgets: readonly ShownWidget[]): void {
    this.boards = boards;
    this.dots?.destroy();
    this.dots = gridDots(boards);
    this.overlay.insert_child_above(this.dots, this.shade);
    this.handles.destroy_all_children();
    const scale = scaleFactor();
    for (const widget of widgets) {
      const { rect } = widget.spot;
      const remove = new St.Button({ style_class: 'kestrel-widgets-remove', child: new St.Icon({ icon_name: 'list-remove-symbolic' }),
        accessible_name: t('widgets-remove', { name: this.dragging.kindName(widget.placed.id) }), can_focus: true });
      remove.connect('clicked', () => this.store.remove(widget.placed.id));
      remove.set_position(rect.x - BUTTON_INSET * scale, rect.y - BUTTON_INSET * scale);
      const corner = new St.Widget({ style_class: 'kestrel-widgets-corner', reactive: true });
      this.handles.add_child(remove);
      this.handles.add_child(corner);
      corner.connect('notify::allocation', () => corner.set_position(rect.x + rect.width - corner.width - 8 * scale, rect.y + rect.height - corner.height - 8 * scale));
      this.dragging.resizeBy(corner, widget.placed.id);
    }
    this.placePicker();
  }

  placePicker(): void {
    this.picker?.place(this.host.pickerArea(), this.store.look);
  }

  private others(): Rect[] {
    return this.layer.widgets.map(widget => widget.spot.rect);
  }

  private landingAt(size: WidgetSize, x: number, y: number) {
    const board = this.boards.find(candidate => candidate.contains(x, y));
    return board ? landing(board, x, y, size, this.others()) : null;
  }

  private addAt(kind: string, size: WidgetSize, x: number, y: number): void {
    const target = this.landingAt(size, x, y);
    this.outline.show(null);
    if (target) this.store.add({ id: newId(), kind, size, display: target.board.display, ...target.cell, options: {} });
  }

  private addFirstFree(kind: string, size: WidgetSize): void {
    for (const board of this.boards) {
      const cell = board.fits(size) ? board.nearestFree({ column: 0, row: 0 }, size, this.others()) : null;
      if (!cell) continue;
      this.store.add({ id: newId(), kind, size, display: board.display, ...cell, options: {} });
      return;
    }
  }

  leave(immediately = false): Promise<void> {
    this.dragging.cancel();
    const { promise, resolve } = Promise.withResolvers<void>();
    const finish = () => {
      this.overlay.remove_child(this.layer.actor);
      if (this.home.below?.get_parent() === this.home.parent) this.home.parent.insert_child_above(this.layer.actor, this.home.below);
      else this.home.parent.insert_child_at_index(this.layer.actor, 0);
      this.overlay.destroy();
      this.host.done();
      resolve();
    };
    if (immediately || stillMotion()) finish();
    else animateActor(this.shade, { opacity: 0, duration: Duration.quick, curve: Curve.gentle, onComplete: finish });
    for (const actor of [this.handles, ...this.picker ? [this.picker.actor] : [], ...this.dots ? [this.dots] : []])
      animateActor(actor, { opacity: 0, duration: immediately || stillMotion() ? 0 : Duration.quick, curve: Curve.gentle });
    return promise;
  }
}
