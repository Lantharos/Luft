import type Clutter from 'gi://Clutter';

import type { Area } from '../toolbar.js';
import { Popover } from './popover.js';

export type FloatingKind = 'colour' | 'themes' | 'widget' | 'lock' | 'notifications';

interface Shown {
  kind: FloatingKind;
  popover: Popover;
  anchor: () => Area | null;
  room: () => Area;
  sync?: () => void;
  closed?: () => void;
}

/** The one popover open beside something that isn't picked out, such as the themes or a widget's options. */
export class Floating {
  private shown: Shown | null = null;

  constructor(private readonly parent: Clutter.Actor) {}

  get kind(): FloatingKind | null {
    return this.shown?.kind ?? null;
  }

  open(kind: FloatingKind, content: Clutter.Actor, anchor: () => Area | null, room: () => Area, sync?: () => void, closed?: () => void): void {
    this.close();
    const popover = new Popover(content);
    this.parent.add_child(popover.actor);
    this.shown = { kind, popover, anchor, room, sync, closed };
    this.place();
    popover.open();
  }

  contains(actor: Clutter.Actor | null): boolean {
    return !!actor && !!this.shown?.popover.actor.contains(actor);
  }

  place(): void {
    const anchor = this.shown?.anchor();
    if (anchor) this.shown!.popover.place(anchor, this.shown!.room());
  }

  sync(): void {
    this.shown?.sync?.();
    this.place();
  }

  close(): void {
    const shown = this.shown;
    this.shown = null;
    shown?.popover.close();
    shown?.closed?.();
  }
}
