import type Clutter from 'gi://Clutter';

import { contrast, type Rgb } from '../../../appearance/color.js';
import { t } from '../../../shared/i18n/index.js';
import { rightToLeft } from '../../../shared/layout/edge.js';
import type { ContextMenus, MenuEntry } from '../../menus/contextMenus.js';
import type { Monitor } from '../../panel/panel.js';
import { visibleWallpaperMonitors } from '../../panel/coverage.js';
import { PlaybackConditions } from '../../wallpaper/conditions.js';
import { wallpaperFloor } from '../../wallpaper/floor.js';
import { stackOverWallpaper } from '../../wallpaper/overWallpaper.js';
import { widgetCatalog } from '../catalog/catalog.js';
import { Pace } from '../core/pace.js';
import { scaleFactor } from '../core/sizes.js';
import type { WidgetOptions } from '../core/types.js';
import { EditMode } from '../edit/editMode.js';
import { hasOptions, widgetOptions } from '../edit/options/content.js';
import { arrange, boardsFor, type Spot } from './arrange.js';
import { newId } from './ids.js';
import type { Board, Rect } from './grid.js';
import { type ShownWidget, WidgetLayer } from './layer.js';
import { type Placed, WidgetStore } from './store.js';

const DARK_INK: Rgb = [27, 27, 31];
const LIGHT_INK: Rgb = [255, 255, 255];

export interface DesktopWidgetsHost {
  readonly menus: ContextMenus;
  readonly desktopLayer: Clutter.Actor;
  monitors(): Monitor[];
  primaryIndex(): number;
  workArea(index: number): Rect;
  customise(): void;
}

export interface WidgetEditing {
  readonly parent: Clutter.Actor;
  readonly tools: Clutter.Actor;
  toDesk(x: number, y: number): [number, number];
  pickerArea(): Rect;
  avoided(): Rect[];
  stepAside(): () => void;
  /** Shows a widget's options beside wherever it is. */
  showOptions(content: Clutter.Actor, beside: () => Rect | null): void;
  /** The glass every widget on glass is made of, to choose beside the rest of a widget's look. */
  glassChoices(): Clutter.Actor;
}

/** The widgets on the desktop: where they are, how they look, when they run, and editing them. */
export class DesktopWidgets {
  private readonly store = new WidgetStore(() => this.render());
  private readonly layer: WidgetLayer;
  private readonly paces = new Map<number, Pace>();
  private readonly conditions = new PlaybackConditions(() => this.syncPaces(), null);
  private unstack: () => void;
  private readonly unwatch: (() => void)[];
  private readonly listeners = new Set<() => void>();
  private boards: Board[] = [];
  private spots = new Map<string, Spot>();
  private visible = true;
  private editing: EditMode | null = null;
  private editingHost: WidgetEditing | null = null;

  constructor(private readonly host: DesktopWidgetsHost) {
    this.layer = new WidgetLayer(widgetCatalog, {
      paceOf: monitor => this.paceOf(monitor),
      save: (id, options) => this.store.update(id, { options }),
      add: (beside, kind, options) => this.addBeside(beside, kind, options),
      created: widget => host.menus.bind(widget.rendered.actor, () => this.menu(widget.placed.id)),
    });
    this.unstack = this.stack();
    this.unwatch = [
      widgetCatalog.watch(() => this.render()),
      wallpaperFloor.watch(() => this.paintInk()),
    ];
    const workAreas = global.display.connect('workareas-changed', () => this.render());
    this.unwatch.push(() => global.display.disconnect(workAreas));
    this.monitorsChanged();
  }

  private stack(): () => void {
    return stackOverWallpaper(this.layer.actor, this.host.desktopLayer);
  }

  get actor(): Clutter.Actor {
    return this.layer.actor;
  }

  /** Where widgets are, and the tile for adding one while editing, for desktop icons to keep clear of. */
  get rects(): Rect[] {
    const add = this.editing?.addRect;
    return [...[...this.spots.values()].map(spot => spot.rect), ...add ? [add] : []];
  }

  /** Settles once every widget shows what it first loads. */
  get ready(): Promise<void> {
    return Promise.all(this.layer.widgets.map(widget => widget.rendered.loaded)).then(() => {});
  }

  watch(changed: () => void): () => void {
    this.listeners.add(changed);
    return () => this.listeners.delete(changed);
  }

  sync(visible: boolean): void {
    this.visible = visible;
    this.layer.actor.visible = visible || !!this.editing;
    this.syncPaces();
  }

  monitorsChanged(): void {
    this.layer.resize(global.stage.width, global.stage.height);
    this.render();
  }

  private paceOf(monitor: number): Pace {
    let pace = this.paces.get(monitor);
    if (!pace) {
      this.paces.set(monitor, pace = new Pace());
      this.syncPaces();
    }
    return pace;
  }

  private syncPaces(): void {
    const seen = this.editing ? null : visibleWallpaperMonitors(this.host.monitors());
    const running = (this.visible || !!this.editing) && this.conditions.displayOn;
    for (const [monitor, pace] of this.paces) pace.set(running && (!seen || seen.has(monitor)), this.conditions.powerSaving);
  }

  render(): void {
    if (!this.host.monitors().length) return;
    this.boards = boardsFor(this.host.monitors(), this.host.primaryIndex(), index => this.host.workArea(index), scaleFactor(), rightToLeft());
    const placed = this.store.placed.filter(widget => widgetCatalog.find(widget.kind));
    this.spots = arrange(placed, this.boards);
    this.layer.show(placed, this.spots);
    this.paintInk();
    this.editing?.layout(this.boards, this.layer.widgets);
    this.changed();
  }

  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }

  private paintInk(): void {
    const monitors = this.host.monitors();
    for (const { spot: { rect, board }, rendered } of this.layer.widgets) {
      const monitor = monitors.find(screen => screen.index === board.monitor) ?? monitors[0];
      const fraction = (value: number, start: number, length: number) => (value - start) / length;
      const { extremes: [darkest, lightest] } = wallpaperFloor.within(fraction(rect.x, monitor.x, monitor.width), fraction(rect.y, monitor.y, monitor.height),
        fraction(rect.x + rect.width, monitor.x, monitor.width), fraction(rect.y + rect.height, monitor.y, monitor.height));
      rendered.frame.darkInk = !!darkest && contrast(DARK_INK, darkest) > contrast(LIGHT_INK, lightest);
    }
  }

  private menu(id: string): MenuEntry[] {
    const widget = this.layer.widget(id);
    const kind = widget && widgetCatalog.find(widget.placed.kind);
    return [
      { label: t('desktop-menu-customise'), run: () => this.host.customise() },
      ...kind && hasOptions(kind) ? [{ label: t('widgets-menu-options'), run: () => {
        this.host.customise();
        this.openOptions(id);
      } }] : [],
      'separator',
      { label: t('widgets-menu-remove'), run: () => this.store.remove(id) },
      ...kind?.menu ? ['separator' as const, ...kind.menu()] : [],
    ];
  }

  openOptions(id: string): void {
    const widget = this.layer.widget(id);
    const kind = widget && widgetCatalog.find(widget.placed.kind);
    const host = this.editingHost;
    if (!widget || !kind || !hasOptions(kind) || !host) return;
    host.showOptions(widgetOptions(kind, { ...kind.defaults, ...widget.placed.options }, widget.placed.material,
      (options, material) => this.store.update(id, { options, material }), () => host.stepAside(), () => host.glassChoices()), () => this.spots.get(id)?.rect ?? null);
  }

  edit(host: WidgetEditing): EditMode {
    this.unstack();
    this.editingHost = host;
    this.editing = new EditMode(this.boards, this.layer, this.store, widgetCatalog, {
      parent: host.parent,
      tools: host.tools,
      toDesk: (x, y) => host.toDesk(x, y),
      pickerArea: () => host.pickerArea(),
      avoided: () => host.avoided(),
      openOptions: id => this.openOptions(id),
      done: () => {
        this.editing = null;
        this.editingHost = null;
        this.unstack = this.stack();
        this.sync(this.visible);
        this.changed();
      },
    });
    this.sync(this.visible);
    this.changed();
    return this.editing;
  }

  private addBeside(beside: string, kind: string, options: WidgetOptions): void {
    const from = this.layer.widget(beside);
    const found = widgetCatalog.find(kind);
    if (!from || !found) return;
    const size = found.sizes[0];
    const taken = [...this.spots.values()].map(spot => spot.rect);
    const cell = from.spot.board.nearestFree(from.spot.cell, size, taken);
    if (!cell) return;
    this.store.add({ id: newId(), kind, size, display: from.spot.board.display, ...cell, material: from.placed.material, options });
  }

  destroy(): void {
    void this.editing?.leave(true);
    for (const stop of this.unwatch) stop();
    this.unstack();
    this.conditions.destroy();
    this.store.destroy();
    this.layer.destroy();
  }
}

export type { Placed, ShownWidget };
