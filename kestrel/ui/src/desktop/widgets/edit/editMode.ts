import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import { animateActor, Curve, Duration, stillMotion } from '../../../shared/motion/motion.js';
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
  addChrome(actor: Clutter.Actor): void;
  removeChrome(actor: Clutter.Actor): void;
  openOptions(id: string): void;
  done(): void;
}

const HIDDEN_WINDOWS = [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG, Meta.WindowType.UTILITY];
const BUTTON_INSET = 14;

/**
 * Editing widgets: the desktop dims and shows its grid, windows step aside, each widget gets a remove button and a
 * corner to resize it by, and a sheet at the bottom offers every kind of widget to add.
 */
export class EditMode {
  private readonly overlay = new St.Widget({ name: 'kestrel-widgets-editing', layout_manager: new Clutter.FixedLayout(), reactive: true, opacity: 0 });
  private readonly shade = new St.Widget({ style_class: 'kestrel-widgets-shade' });
  private readonly handles = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  private readonly outline = new DropOutline();
  private readonly bar: St.BoxLayout;
  private readonly picker: Picker;
  private readonly dragging: Dragging;
  private dots: St.DrawingArea | null = null;
  private grab: Clutter.Grab;
  private readonly home: { parent: Clutter.Actor; below: Clutter.Actor | null };
  private readonly faded = new Set<Meta.WindowActor>();
  private left = false;

  constructor(private boards: Board[], private readonly layer: WidgetLayer, private readonly store: WidgetStore, catalog: WidgetCatalog, private readonly host: EditHost) {
    const parent = layer.actor.get_parent()!;
    this.home = { parent, below: layer.actor.get_previous_sibling() };
    this.fadeWindows();
    this.overlay.set_size(global.stage.width, global.stage.height);
    this.shade.set_size(global.stage.width, global.stage.height);
    parent.remove_child(layer.actor);
    for (const child of [this.shade, layer.actor, this.handles, this.outline.actor]) this.overlay.add_child(child);
    const look = segmented<Material>([{ value: 'glass', label: t('widgets-look-glass') }, { value: 'plain', label: t('widgets-look-plain') }], store.look,
      material => (store.look = material));
    const done = new St.Button({ style_class: 'kestrel-widgets-done', label: t('widgets-done'), can_focus: true });
    done.connect('clicked', () => this.leave());
    this.bar = new St.BoxLayout({ style_class: 'kestrel-widgets-bar' });
    this.bar.add_child(look);
    this.bar.add_child(done);
    this.overlay.add_child(this.bar);
    this.dragging = new Dragging(this.overlay, layer, this.outline, {
      boards: () => this.boards,
      moved: (id, target) => store.update(id, { display: target.board.display, column: target.cell.column, row: target.cell.row, size: target.size }),
      clicked: id => host.openOptions(id),
      kindOf: id => catalog.find(layer.widget(id)!.placed.kind)!,
    });
    this.picker = new Picker(catalog, store.look, {
      add: (kind, size) => this.addFirstFree(kind, size),
      dropAt: (kind, size, x, y) => this.addAt(kind, size, x, y),
      showDrop: (size, x, y) => this.outline.show(x === null ? null : this.landingAt(size, x, y!)?.rect ?? null),
    });
    this.overlay.add_child(this.picker.actor);
    this.overlay.connect('key-press-event', (_actor, event) => {
      if (event.get_key_symbol() !== Clutter.KEY_Escape) return Clutter.EVENT_PROPAGATE;
      this.leave();
      return Clutter.EVENT_STOP;
    });
    host.addChrome(this.overlay);
    this.grab = global.stage.grab(this.overlay);
    this.layout(boards, layer.widgets);
    this.picker.focus();
    animateActor(this.overlay, { opacity: 255, duration: stillMotion() ? 0 : Duration.moderate, curve: Curve.decelerate });
  }

  private fadeWindows(): void {
    const workspace = global.workspace_manager.get_active_workspace();
    for (const actor of global.get_window_actors()) {
      const window = actor.meta_window;
      if (!window || !HIDDEN_WINDOWS.includes(window.window_type) || !window.located_on_workspace(workspace) || window.minimized) continue;
      this.faded.add(actor);
      actor.connectObject('destroy', () => this.faded.delete(actor), this.overlay);
      animateActor(actor, { opacity: 0, duration: stillMotion() ? 0 : Duration.quick, curve: Curve.gentle });
    }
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
    const primary = boards[0];
    const [, barWidth] = this.bar.get_preferred_width(-1);
    this.bar.set_position(primary.area.x + primary.area.width - barWidth - 32 * scale, primary.area.y + 24 * scale);
    this.picker.place(primary.area, this.store.look);
  }

  /** Hides editing while a window of its own, such as the file chooser, is in front. */
  stepAside(): () => void {
    this.grab.dismiss();
    this.overlay.hide();
    return () => {
      if (this.left) return;
      this.overlay.show();
      this.grab = global.stage.grab(this.overlay);
    };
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

  leave(immediately = false): void {
    if (this.left) return;
    this.left = true;
    this.grab.dismiss();
    this.dragging.cancel();
    this.fadeBack();
    const finish = () => {
      this.overlay.remove_child(this.layer.actor);
      if (this.home.below?.get_parent() === this.home.parent) this.home.parent.insert_child_above(this.layer.actor, this.home.below);
      else this.home.parent.insert_child_at_index(this.layer.actor, 0);
      this.host.removeChrome(this.overlay);
      this.overlay.destroy();
      this.host.done();
    };
    if (immediately || stillMotion()) finish();
    else animateActor(this.shade, { opacity: 0, duration: Duration.quick, curve: Curve.gentle, onComplete: finish });
    for (const actor of [this.handles, this.bar, this.picker.actor, ...this.dots ? [this.dots] : []])
      animateActor(actor, { opacity: 0, duration: immediately || stillMotion() ? 0 : Duration.quick, curve: Curve.gentle });
  }

  private fadeBack(): void {
    for (const actor of this.faded) animateActor(actor, { opacity: 255, duration: stillMotion() ? 0 : Duration.quick, curve: Curve.gentle });
  }
}
