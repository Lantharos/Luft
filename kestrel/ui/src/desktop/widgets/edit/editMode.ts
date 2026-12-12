import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { animateActor, Curve, Duration, Spring, stillMotion } from '../../../shared/motion/motion.js';
import type { WidgetCatalog } from '../catalog/catalog.js';
import { scaleFactor } from '../core/sizes.js';
import type { WidgetSize } from '../core/types.js';
import { newId } from '../desktop/ids.js';
import type { Board, Rect } from '../desktop/grid.js';
import type { ShownWidget, WidgetLayer } from '../desktop/layer.js';
import type { WidgetStore } from '../desktop/store.js';
import { AddTile } from './addTile.js';
import { Dragging } from './dragging.js';
import { WidgetHandles } from './handles.js';
import { DropOutline, gridDots, SnapGhosts } from './outline.js';
import { Picker } from './picker/picker.js';
import { landing } from './placing.js';

export interface EditHost {
  readonly parent: Clutter.Actor;
  readonly tools: Clutter.Actor;
  toDesk(x: number, y: number): [number, number];
  openOptions(id: string): void;
  pickerArea(): Rect;
  /** What else on the desktop new widgets keep clear of while editing. */
  avoided(): Rect[];
  done(): void;
}

const RISE = 24;

/**
 * Editing widgets while customising the desktop: the desktop shows its grid, each widget gets a remove button and a
 * corner to resize it by, and the sheet of every kind of widget opens when asked for.
 */
export class EditMode {
  readonly overlay = new St.Widget({ name: 'kestrel-widgets-editing', layout_manager: new Clutter.FixedLayout(), reactive: true, opacity: 0 });
  private readonly handles: WidgetHandles;
  private readonly outline = new DropOutline();
  private readonly ghosts = new SnapGhosts();
  private readonly add = new AddTile(() => this.togglePicker());
  private readonly dragger: Dragging;
  private readonly catalog: WidgetCatalog;
  private picker: Picker | null = null;
  private dots: St.DrawingArea | null = null;
  private readonly home: { parent: Clutter.Actor; below: Clutter.Actor | null };

  constructor(private boards: Board[], private readonly layer: WidgetLayer, private readonly store: WidgetStore, catalog: WidgetCatalog, private readonly host: EditHost) {
    this.catalog = catalog;
    const parent = layer.actor.get_parent()!;
    this.home = { parent, below: layer.actor.get_previous_sibling() };
    this.overlay.set_size(global.stage.width, global.stage.height);
    parent.remove_child(layer.actor);
    const kindOf = (id: string) => catalog.find(layer.widget(id)!.placed.kind)!;
    this.handles = new WidgetHandles(kindOf, id => store.remove(id), (knob, id) => this.dragger.resizeBy(knob, id));
    for (const child of [this.add.actor, layer.actor, this.ghosts.actor, this.handles.actor, this.outline.actor]) this.overlay.add_child(child);
    this.dragger = new Dragging(this.overlay, layer, this.outline, this.ghosts, {
      toDesk: (x, y) => host.toDesk(x, y),
      boards: () => this.boards,
      moved: (id, target) => store.update(id, { display: target.board.display, column: target.cell.column, row: target.cell.row, size: target.size }),
      clicked: id => host.openOptions(id),
      kindOf,
      hovered: id => this.handles.hover(id),
    });
    host.parent.insert_child_at_index(this.overlay, 0);
    this.layout(boards, layer.widgets);
    this.handles.greet();
    animateActor(this.overlay, { opacity: 255, duration: stillMotion() ? 0 : Duration.moderate, curve: Curve.decelerate });
  }

  /** Where the tile for adding a widget is, for desktop icons to keep clear of. */
  get addRect(): Rect | null {
    return this.add.rect;
  }

  get dragging(): boolean {
    return this.dragger.busy;
  }

  get picking(): boolean {
    return !!this.picker;
  }

  claims(actor: Clutter.Actor | null, x: number, y: number): boolean {
    if (this.dragger.cornerAt(x, y)) return true;
    return !!actor && this.contains(actor);
  }

  private contains(actor: Clutter.Actor): boolean {
    return this.handles.actor.contains(actor) || this.layer.actor.contains(actor) || this.add.actor.contains(actor) || !!this.picker?.actor.contains(actor);
  }

  togglePicker(): void {
    if (this.picker) {
      this.closePicker();
      return;
    }
    this.picker = new Picker(this.catalog, {
      add: (kind, size) => this.addFirstFree(kind, size),
      dropAt: (kind, size, x, y) => this.addAt(kind, size, x, y),
      showDrop: (size, x, y) => this.outline.show(x === null ? null : this.landingUnder(size, x, y!)?.rect ?? null),
    });
    this.host.tools.add_child(this.picker.actor);
    this.add.open = true;
    this.placePicker();
    this.picker.focus();
    this.picker.actor.opacity = 0;
    this.picker.actor.translation_y = RISE * scaleFactor();
    animateActor(this.picker.actor, { opacity: 255, translation_y: 0, spring: Spring.smooth });
  }

  closePicker(): void {
    const picker = this.picker;
    if (!picker) return;
    this.picker = null;
    this.add.open = false;
    this.outline.show(null);
    animateActor(picker.actor, { opacity: 0, translation_y: RISE * scaleFactor(), duration: Duration.quick, curve: Curve.decelerate, onStopped: () => picker.actor.destroy() });
  }

  layout(boards: Board[], widgets: readonly ShownWidget[]): void {
    this.boards = boards;
    this.dots?.destroy();
    this.dots = gridDots(boards);
    this.overlay.insert_child_at_index(this.dots, 0);
    this.handles.layout(widgets);
    const free = this.firstFree('small');
    this.add.place(free && free.board.rectOf(free.cell, 'small'));
    this.placePicker();
  }

  placePicker(): void {
    const [x, y] = this.add.actor.get_transformed_position();
    const [width, height] = this.add.actor.get_transformed_size();
    this.picker?.place(this.host.pickerArea(), { x, y, width, height });
  }

  private others(): Rect[] {
    return this.layer.widgets.map(widget => widget.spot.rect);
  }

  private landingUnder(size: WidgetSize, pointerX: number, pointerY: number) {
    const [x, y] = this.host.toDesk(pointerX, pointerY);
    const board = this.boards.find(candidate => candidate.contains(x, y));
    if (!board) return null;
    const { width, height } = board.sizeOf(size);
    return this.landingAt(size, x - width / 2, y - height / 2);
  }

  private landingAt(size: WidgetSize, x: number, y: number) {
    const board = this.boards.find(candidate => candidate.contains(x, y));
    return board ? landing(board, x, y, size, this.others()) : null;
  }

  private addAt(kind: string, size: WidgetSize, x: number, y: number): void {
    const target = this.landingUnder(size, x, y);
    this.outline.show(null);
    if (target) this.store.add({ id: newId(), kind, size, display: target.board.display, ...target.cell, material: 'glass', options: {} });
  }

  private firstFree(size: WidgetSize) {
    for (const board of this.boards) {
      const cell = board.fits(size) ? board.nearestFree({ column: 0, row: 0 }, size, [...this.others(), ...this.host.avoided()]) : null;
      if (cell) return { board, cell };
    }
    return null;
  }

  private addFirstFree(kind: string, size: WidgetSize): void {
    const free = this.firstFree(size);
    if (free) this.store.add({ id: newId(), kind, size, display: free.board.display, ...free.cell, material: 'glass', options: {} });
  }

  leave(immediately = false): Promise<void> {
    this.dragger.cancel();
    const { promise, resolve } = Promise.withResolvers<void>();
    const finish = () => {
      this.overlay.remove_child(this.layer.actor);
      if (this.home.below?.get_parent() === this.home.parent) this.home.parent.insert_child_above(this.layer.actor, this.home.below);
      else this.home.parent.insert_child_at_index(this.layer.actor, 0);
      this.overlay.destroy();
      this.host.done();
      resolve();
    };
    const quickly = immediately || stillMotion();
    this.closePicker();
    for (const actor of [this.handles.actor, this.add.actor, ...this.dots ? [this.dots] : []])
      animateActor(actor, { opacity: 0, duration: quickly ? 0 : Duration.quick, curve: Curve.gentle });
    if (quickly) finish();
    else GLib.timeout_add(GLib.PRIORITY_DEFAULT, Duration.quick, () => {
      finish();
      return GLib.SOURCE_REMOVE;
    });
    return promise;
  }
}
