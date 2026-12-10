import Clutter from 'gi://Clutter';
import type St from 'gi://St';

import { stepElement, stepIsland, type Arrangement, type Direction, type IslandBox } from '../../../../../../../packages/web/ui/src/taskbar/arrangement/index';
import { rightToLeft } from '../../../../shared/layout/edge.js';
import type { Island } from '../../../panel/islands/islandSet.js';
import type { KestrelPanel } from '../../../panel/panel.js';
import type { Grip } from './drag.js';
import type { Handles } from './handles.js';

const ELEMENT_RADIUS = 12;

type Item = { island: string } | { element: string };

const DIRECTIONS = new Map<number, Direction>([
  [Clutter.KEY_Left, [-1, 0]], [Clutter.KEY_Right, [1, 0]], [Clutter.KEY_Up, [0, -1]], [Clutter.KEY_Down, [0, 1]],
]);

export interface KeysHost {
  readonly panel: KestrelPanel;
  readonly handles: Handles;
  readonly spots: IslandBox[];
  readonly joined: boolean;
  readonly announcer: St.Widget;
  draft(): Arrangement;
  save(arrangement: Arrangement): void;
}

/** Tab goes through the taskbar's islands and what's in them, and the arrow keys move the one that's focused. */
export class ArrangeKeys {
  private picked: Item | null = null;

  constructor(private readonly host: KeysHost) {}

  private get islands(): readonly Island[] {
    return this.host.panel.islandSet.islands;
  }

  private get items(): Item[] {
    return this.islands.flatMap(island => [{ island: island.elements[0] }, ...island.elements.map(element => ({ element }))]);
  }

  private islandOf(element: string): Island | null {
    return this.islands.find(island => island.elements.includes(element)) ?? null;
  }

  focusGrip(grip: Grip): void {
    this.pick('island' in grip ? { island: grip.island.elements[0] } : { element: grip.element });
  }

  refocus(): void {
    if (this.picked) this.pick(this.picked);
  }

  clear(): void {
    this.picked = null;
    this.host.handles.focus(null, 0);
  }

  press(event: Clutter.Event): boolean {
    const key = event.get_key_symbol();
    if (key === Clutter.KEY_Tab || key === Clutter.KEY_ISO_Left_Tab) {
      const backwards = key === Clutter.KEY_ISO_Left_Tab || (event.get_state() & Clutter.ModifierType.SHIFT_MASK) !== 0;
      this.step(backwards ? -1 : 1);
      return Clutter.EVENT_STOP;
    }
    const direction = DIRECTIONS.get(key);
    const { host, picked } = this;
    if (!direction || !picked) return Clutter.EVENT_PROPAGATE;
    if ('element' in picked) host.save(stepElement(host.draft(), picked.element, direction, host.spots, host.joined, rightToLeft()));
    else {
      const island = this.islandOf(picked.island);
      if (island) host.save(stepIsland(host.draft(), island.spot, direction, host.spots, host.joined));
    }
    return Clutter.EVENT_STOP;
  }

  private step(by: number): void {
    const items = this.items;
    const index = items.findIndex(item => this.same(item, this.picked));
    this.pick(items[(index + by + items.length) % items.length]);
  }

  private same(item: Item, other: Item | null): boolean {
    if (!other) return false;
    if ('island' in item && 'island' in other) return this.islandOf(item.island) === this.islandOf(other.island);
    return 'element' in item && 'element' in other && item.element === other.element;
  }

  private pick(item: Item): void {
    this.picked = item;
    const { handles, panel, announcer } = this.host;
    const { elements } = panel;
    const island = 'island' in item ? this.islandOf(item.island) : null;
    const named = island ? island.elements : 'element' in item ? [item.element] : [];
    announcer.accessible_name = named.map(id => elements.label(id)).join(', ');
    if (island) handles.focus(island.actor, panel.screen.metrics.radius);
    else if ('element' in item) handles.focus(panel.elements.actor(item.element), ELEMENT_RADIUS);
  }
}
