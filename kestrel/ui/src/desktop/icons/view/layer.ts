import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { glide, stillMotion } from '../../../shared/motion/motion.js';
import { placedRect, type Layout, type Rect, type Spot } from '../model/placement.js';
import type { Entry } from '../sources/entry.js';
import { DesktopIcon } from './icon.js';
import { Selection } from './selection.js';

export interface LayerHost {
  activate(ids: string[]): void;
  key(symbol: number, control: boolean): boolean;
  pressed(): void;
}

type Direction = 'left' | 'right' | 'up' | 'down';

const ARROWS = new Map<number, Direction>([
  [Clutter.KEY_Left, 'left'], [Clutter.KEY_Right, 'right'], [Clutter.KEY_Up, 'up'], [Clutter.KEY_Down, 'down'],
]);
const CONTROL = Clutter.ModifierType.CONTROL_MASK;
const SHIFT = Clutter.ModifierType.SHIFT_MASK;

function contains(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

function centre(rect: Rect): [number, number] {
  return [rect.x + rect.width / 2, rect.y + rect.height / 2];
}

export class DesktopLayer {
  readonly actor = new St.Widget({ name: 'kestrel-desktop-icons', reactive: true, can_focus: true, layout_manager: new Clutter.FixedLayout() });
  readonly selection = new Selection(() => this.paintSelection());
  private readonly icons = new Map<string, DesktopIcon>();
  private readonly owners = new WeakMap<Clutter.Actor, string>();
  private order: string[] = [];
  private spots = new Map<string, Spot>();
  private layout: Layout | null = null;
  private band: { actor: St.Widget; grab: Clutter.Grab; x: number; y: number; added: Set<string> } | null = null;
  private pressedSelected: string | null = null;
  private lastClick = { id: '', time: 0, x: 0, y: 0 };
  private shown = false;

  constructor(private readonly host: LayerHost, private readonly created: (icon: DesktopIcon) => void) {
    this.actor.connect('button-press-event', (_actor, event) => this.press(event));
    this.actor.connect('button-release-event', (_actor, event) => this.release(event));
    this.actor.connect('motion-event', (_actor, event) => this.motion(event));
    this.actor.connect('key-press-event', (_actor, event) => this.keyPress(event));
  }

  get ids(): readonly string[] {
    return this.order;
  }

  icon(id: string): DesktopIcon | undefined {
    return this.icons.get(id);
  }

  get selected(): DesktopIcon[] {
    return this.selection.all.flatMap(id => this.icons.get(id) ?? []);
  }

  show(entries: readonly Entry[], spots: Map<string, Spot>, layout: Layout, iconSize: number): void {
    const present = new Set(entries.map(entry => entry.id));
    for (const [id, icon] of this.icons) {
      if (present.has(id)) continue;
      icon.destroy();
      this.icons.delete(id);
    }
    const animate = this.shown && !stillMotion();
    for (const entry of entries) {
      const spot = spots.get(entry.id)!;
      const area = layout.areas[spot.area];
      const [x, y] = [area.x + spot.x, area.y + spot.y];
      const metrics = { icon: iconSize, cell: layout.frames[spot.area].cell };
      let icon = this.icons.get(entry.id);
      if (!icon) {
        icon = new DesktopIcon(entry, metrics);
        this.icons.set(entry.id, icon);
        this.owners.set(icon.actor, entry.id);
        this.actor.add_child(icon.actor);
        icon.place(x, y);
        this.created(icon);
        continue;
      }
      icon.update(entry, metrics);
      const moved = this.spots.get(entry.id);
      if (animate && moved && (moved.area !== spot.area || moved.x !== spot.x || moved.y !== spot.y)) {
        const [fromX, fromY] = [icon.actor.x, icon.actor.y];
        icon.place(x, y);
        icon.actor.set_translation(fromX - icon.actor.x, fromY - icon.actor.y, 0);
        glide(icon.actor, { translation_x: 0, translation_y: 0 });
      } else {
        icon.place(x, y);
      }
    }
    this.order = entries.map(entry => entry.id);
    this.spots = spots;
    this.layout = layout;
    this.shown = true;
    this.selection.retain(present);
    this.paintSelection();
  }

  paintInk(onLight: (rect: Rect) => boolean): void {
    for (const [id, icon] of this.icons) icon.darkInk = onLight(this.rectOf(id));
  }

  resize(width: number, height: number): void {
    this.actor.set_position(0, 0);
    this.actor.set_size(width, height);
  }

  rectOf(id: string): Rect {
    const icon = this.icons.get(id)!;
    return placedRect(this.layout!, this.spots.get(id)!, icon.entry.span);
  }

  setDown(ids: string[], dx: number, dy: number): void {
    for (const id of ids) {
      const actor = this.icons.get(id)!.actor;
      actor.set_position(actor.x + dx, actor.y + dy);
    }
  }

  spotOf(id: string): Spot {
    return this.spots.get(id)!;
  }

  get currentLayout(): Layout {
    return this.layout!;
  }

  idAt(x: number, y: number, skipping: ReadonlySet<string> = new Set()): string | null {
    return this.order.find(id => !skipping.has(id) && contains(this.rectOf(id), x, y)) ?? null;
  }

  private ownerOf(actor: Clutter.Actor | null): string | null {
    for (let current = actor; current && current !== this.actor; current = current.get_parent()) {
      const id = this.owners.get(current);
      if (id) return id;
    }
    return null;
  }

  private paintSelection(): void {
    for (const [id, icon] of this.icons) icon.selected = this.selection.has(id);
  }

  private press(event: Clutter.Event): boolean {
    this.host.pressed();
    const id = this.ownerOf(global.stage.get_event_actor(event));
    const button = event.get_button();
    const state = event.get_state();
    this.pressedSelected = null;
    if (!id) {
      if (!(state & (CONTROL | SHIFT))) this.selection.clear();
      this.actor.grab_key_focus();
      if (button === Clutter.BUTTON_PRIMARY) this.startBand(event);
      return Clutter.EVENT_PROPAGATE;
    }
    this.icons.get(id)!.actor.grab_key_focus();
    if (button === Clutter.BUTTON_PRIMARY && this.doubleClicked(id, event)) {
      this.host.activate(this.selection.has(id) ? this.selection.all : [id]);
      return Clutter.EVENT_STOP;
    }
    if (button === Clutter.BUTTON_PRIMARY && state & CONTROL) this.selection.toggle(id);
    else if (button === Clutter.BUTTON_PRIMARY && state & SHIFT) this.selection.extend(id, this.order);
    else if (!this.selection.has(id)) this.selection.only(id);
    else if (button === Clutter.BUTTON_PRIMARY) this.pressedSelected = id;
    return Clutter.EVENT_PROPAGATE;
  }

  private doubleClicked(id: string, event: Clutter.Event): boolean {
    const [x, y] = event.get_coords();
    const time = event.get_time();
    const { double_click_time: interval, double_click_distance: distance } = global.stage.context.get_settings();
    const last = this.lastClick;
    const double = last.id === id && time - last.time <= interval && Math.hypot(x - last.x, y - last.y) <= distance;
    this.lastClick = double ? { id: '', time: 0, x: 0, y: 0 } : { id, time, x, y };
    return double;
  }

  private release(event: Clutter.Event): boolean {
    if (this.band) {
      this.endBand();
      return Clutter.EVENT_STOP;
    }
    if (this.pressedSelected && this.ownerOf(global.stage.get_event_actor(event)) === this.pressedSelected) this.selection.only(this.pressedSelected);
    this.pressedSelected = null;
    return Clutter.EVENT_PROPAGATE;
  }

  dragStarted(): void {
    this.pressedSelected = null;
  }

  private startBand(event: Clutter.Event): void {
    const [x, y] = event.get_coords();
    const actor = new St.Widget({ style_class: 'kestrel-desktop-band', x, y, width: 0, height: 0 });
    this.actor.add_child(actor);
    const grab = global.stage.grab(this.actor);
    grab.connect('notify::revoked', () => {
      if (grab.revoked && this.band?.grab === grab) this.endBand();
    });
    this.band = { actor, grab, x, y, added: new Set(event.get_state() & (CONTROL | SHIFT) ? this.selection.all : []) };
  }

  private motion(event: Clutter.Event): boolean {
    if (!this.band) return Clutter.EVENT_PROPAGATE;
    const [x, y] = event.get_coords();
    const rect = { x: Math.min(x, this.band.x), y: Math.min(y, this.band.y), width: Math.abs(x - this.band.x), height: Math.abs(y - this.band.y) };
    this.band.actor.set_position(rect.x, rect.y);
    this.band.actor.set_size(rect.width, rect.height);
    const inside = this.order.filter(id => {
      const icon = this.rectOf(id);
      return icon.x < rect.x + rect.width && rect.x < icon.x + icon.width && icon.y < rect.y + rect.height && rect.y < icon.y + icon.height;
    });
    this.selection.set(new Set([...this.band.added, ...inside]));
    return Clutter.EVENT_STOP;
  }

  private endBand(): void {
    const { actor, grab } = this.band!;
    this.band = null;
    grab.dismiss();
    actor.destroy();
  }

  private focusedId(): string | null {
    return this.ownerOf(global.stage.get_key_focus());
  }

  private neighbour(from: string, direction: Direction): string | null {
    const [x, y] = centre(this.rectOf(from));
    let best: string | null = null;
    let bestScore = Infinity;
    for (const id of this.order) {
      if (id === from) continue;
      const [cx, cy] = centre(this.rectOf(id));
      const [along, across] = direction === 'left' ? [x - cx, cy - y] : direction === 'right' ? [cx - x, cy - y] : direction === 'up' ? [y - cy, cx - x] : [cy - y, cx - x];
      if (along <= 0) continue;
      const score = along + 2 * Math.abs(across);
      if (score < bestScore) {
        best = id;
        bestScore = score;
      }
    }
    return best;
  }

  private keyPress(event: Clutter.Event): boolean {
    const symbol = event.get_key_symbol();
    const state = event.get_state();
    const direction = ARROWS.get(symbol);
    if (direction) {
      const from = this.focusedId();
      const to = from ? this.neighbour(from, direction) : this.order[0];
      if (!to) return Clutter.EVENT_STOP;
      this.icons.get(to)!.actor.grab_key_focus();
      if (state & SHIFT) this.selection.extend(to, this.order);
      else if (!(state & CONTROL)) this.selection.only(to);
      return Clutter.EVENT_STOP;
    }
    if (symbol === Clutter.KEY_space && state & CONTROL) {
      const focused = this.focusedId();
      if (focused) this.selection.toggle(focused);
      return Clutter.EVENT_STOP;
    }
    if ((symbol === Clutter.KEY_a || symbol === Clutter.KEY_A) && state & CONTROL) {
      this.selection.set(this.order);
      return Clutter.EVENT_STOP;
    }
    if (symbol === Clutter.KEY_Escape && this.selection.size) {
      this.selection.clear();
      return Clutter.EVENT_STOP;
    }
    if ((symbol === Clutter.KEY_Return || symbol === Clutter.KEY_KP_Enter) && this.selection.size) {
      this.host.activate(this.selection.all);
      return Clutter.EVENT_STOP;
    }
    return this.host.key(symbol, !!(state & CONTROL)) ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
  }

  destroy(): void {
    if (this.band) this.endBand();
    this.actor.destroy();
  }
}
