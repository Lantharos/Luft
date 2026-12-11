import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { scaleFactor } from '../../widgets/core/sizes.js';
import type { Area } from '../toolbar.js';
import { Popover, type Side } from './popover.js';
import { areaOf, Rings, type Outline } from './rings.js';

export { areaOf, type Outline } from './rings.js';
export type Shown = 'hovered' | 'selected' | null;
/** Where it was clicked to pick it, or null when it was picked some other way, such as from Settings. */
export type At = [number, number] | null;

/** What a press on an editable thing does while the pointer moves, once it's clearly a drag. */
export interface Gesture {
  follow(x: number, y: number): void;
  end(x: number, y: number): void;
}

/** The options a selected thing shows beside itself, for what can't be done to it directly. */
export interface Options {
  readonly actor: Clutter.Actor;
  sync(): void;
}

/** Something on the lifted desktop that can be picked out and changed. Points are on the desktop, before lifting. */
export interface Editable {
  readonly cursor: Clutter.CursorType;
  /** Its outlines, or with a point, only those of the part there. */
  outlines(at?: At): Outline[];
  hit(x: number, y: number, source: Clutter.Actor | null): boolean;
  options(at: At): Options | null;
  /** Which part of it a click picks, when its parts have options of their own. */
  part?(at: At): string;
  /** What a click does instead of picking it out. */
  click?(): void;
  anchor?(at: At): Area;
  grab?(x: number, y: number, source: Clutter.Actor | null): Gesture | null;
  scroll?(step: 1 | -1): void;
  show?(shown: Shown): void;
  sync?(): void;
}

export interface SelectionHost {
  readonly controls: Clutter.Actor;
  readonly cursor: Clutter.Actor;
  toScreen(area: Area): Area;
  room(): Area;
  beside(area: Area): Beside | null;
}

/** Where options for something on a side taskbar go instead: across the whole bar, on the side away from the screen's edge. */
export interface Beside {
  anchor: Area;
  side: Side;
}

interface Press {
  editable: Editable;
  gesture: Gesture | null;
  x: number;
  y: number;
  dragging: boolean;
}

/**
 * Which thing on the lifted desktop is under the pointer and which is picked: a ring shows each, and the picked one
 * keeps its options beside it until something else is picked.
 */
export class Selection {
  readonly rings = new Rings();
  private hovered: Editable | null = null;
  private hoveredOutlines: Outline[] = [];
  private picked: Editable | null = null;
  private press: Press | null = null;
  private popover: Popover | null = null;
  private options: Options | null = null;
  private pickedAt: At = null;
  private part = '';
  private scrolled = 0;

  constructor(private readonly editables: readonly Editable[], private readonly host: SelectionHost) {}

  get selected(): Editable | null {
    return this.picked;
  }

  get pressing(): boolean {
    return !!this.press;
  }

  private at(x: number, y: number, source: Clutter.Actor | null): Editable | null {
    return this.editables.find(editable => editable.hit(x, y, source)) ?? null;
  }

  pressAt(x: number, y: number, source: Clutter.Actor | null): boolean {
    const editable = this.at(x, y, source);
    if (!editable) {
      this.select(null);
      return false;
    }
    this.press = { editable, gesture: editable.grab?.(x, y, source) ?? null, x, y, dragging: false };
    return true;
  }

  motion(x: number, y: number, source: Clutter.Actor | null): void {
    const press = this.press;
    if (!press) {
      this.hover(this.at(x, y, source), [x, y]);
      return;
    }
    if (!press.gesture) return;
    if (!press.dragging && Math.hypot(x - press.x, y - press.y) < St.Settings.get().drag_threshold * scaleFactor()) return;
    if (!press.dragging) {
      press.dragging = true;
      this.popover?.hide();
      this.rings.show([]);
      this.host.cursor.set_cursor_type(Clutter.CursorType.GRABBING);
    }
    press.gesture.follow(x, y);
  }

  release(x: number, y: number): void {
    const press = this.press;
    this.press = null;
    if (!press) return;
    if (press.dragging) {
      press.gesture!.end(x, y);
      this.host.cursor.set_cursor_type(press.editable.cursor);
      this.popover?.show();
    }
    if (!press.dragging && press.editable.click) {
      press.editable.click();
      this.select(null);
      return;
    }
    if (!press.dragging || press.editable === this.picked) this.select(press.editable, [x, y]);
  }

  /** Scrolls what's under the pointer a step up or down, gathering smooth scrolling into steps. */
  scroll(x: number, y: number, event: Clutter.Event): boolean {
    const editable = this.at(x, y, null);
    if (!editable?.scroll) return false;
    if (event.get_flags() & Clutter.EventFlags.FLAG_POINTER_EMULATED) return true;
    const direction = event.get_scroll_direction();
    if (direction === Clutter.ScrollDirection.UP || direction === Clutter.ScrollDirection.DOWN) {
      editable.scroll(direction === Clutter.ScrollDirection.UP ? 1 : -1);
      return true;
    }
    this.scrolled -= event.get_scroll_delta()[1];
    while (Math.abs(this.scrolled) >= 1) {
      const step = Math.sign(this.scrolled) as 1 | -1;
      this.scrolled -= step;
      editable.scroll(step);
    }
    return true;
  }

  leave(): void {
    this.hover(null);
  }

  private hover(editable: Editable | null, at: At = null): void {
    const outlines = editable?.outlines(at) ?? [];
    if (editable === this.hovered && sameOutlines(outlines, this.hoveredOutlines)) return;
    this.hoveredOutlines = outlines;
    if (editable !== this.hovered) {
      if (this.hovered !== this.picked) this.hovered?.show?.(null);
      this.hovered = editable;
      if (editable && editable !== this.picked) editable.show?.('hovered');
      this.host.cursor.set_cursor_type(editable?.cursor ?? Clutter.CursorType.INHERIT);
    }
    this.paintRings();
  }

  select(editable: Editable | null, at: At = null): void {
    const part = editable?.part?.(at) ?? '';
    this.pickedAt = at;
    if (editable === this.picked && part === this.part) {
      this.place();
      return;
    }
    const before = this.picked;
    this.picked = editable;
    this.part = part;
    if (before !== editable) {
      before?.show?.(before === this.hovered ? 'hovered' : null);
      editable?.show?.('selected');
    }
    this.popover?.close();
    this.popover = null;
    this.options = editable?.options(at) ?? null;
    if (this.options) {
      this.popover = new Popover(this.options.actor);
      this.host.controls.add_child(this.popover.actor);
    }
    this.place();
    this.popover?.open();
  }

  /** Puts the rings and the open options where things are now, after something moved or changed size. */
  place(): void {
    this.paintRings();
    if (!this.popover || !this.picked) return;
    const anchor = this.picked.anchor?.(this.pickedAt) ?? union(this.picked.outlines().map(areaOf));
    if (!anchor) return;
    const beside = this.host.beside(anchor);
    this.popover.place(this.host.toScreen(beside?.anchor ?? anchor), this.host.room(), beside?.side);
  }

  private paintRings(): void {
    if (this.press?.dragging) return;
    const picked = this.picked?.outlines(this.pickedAt) ?? [];
    const hovered = this.hoveredOutlines.filter(outline => !picked.some(shown => sameShape(shown.of, outline.of)));
    this.rings.show(picked, hovered);
  }

  sync(): void {
    for (const editable of this.editables) editable.sync?.();
    this.options?.sync();
    this.place();
  }

  destroy(): void {
    this.popover?.close();
    this.popover = null;
  }
}

export function union(areas: readonly Area[]): Area | null {
  if (!areas.length) return null;
  const x = Math.min(...areas.map(area => area.x));
  const y = Math.min(...areas.map(area => area.y));
  return { x, y, width: Math.max(...areas.map(area => area.x + area.width)) - x, height: Math.max(...areas.map(area => area.y + area.height)) - y };
}

function sameOutlines(one: readonly Outline[], other: readonly Outline[]): boolean {
  return one.length === other.length && one.every((outline, index) => sameShape(outline.of, other[index].of));
}

function sameShape(one: Outline['of'], other: Outline['of']): boolean {
  if (one instanceof Clutter.Actor || other instanceof Clutter.Actor) return one === other;
  return one.x === other.x && one.y === other.y && one.width === other.width && one.height === other.height;
}
