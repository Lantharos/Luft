import Clutter from 'gi://Clutter';
import St from 'gi://St';

import type { Edge } from '../../../../shared/layout/edge.js';
import type { Island } from '../../../panel/islands/islandSet.js';
import { deskBox } from '../../lift/lift.js';

const HANDLE_LENGTH = 36;
const HANDLE_DEPTH = 18;
const HANDLE_GAP = 4;
const RING = 4;

type Box = { x: number; y: number; width: number; height: number };

function handleBox({ x, y, width, height }: Box, edge: Edge): Box {
  switch (edge) {
    case 'bottom': return { x: x + (width - HANDLE_LENGTH) / 2, y: y - HANDLE_GAP - HANDLE_DEPTH, width: HANDLE_LENGTH, height: HANDLE_DEPTH };
    case 'top': return { x: x + (width - HANDLE_LENGTH) / 2, y: y + height + HANDLE_GAP, width: HANDLE_LENGTH, height: HANDLE_DEPTH };
    case 'left': return { x: x + width + HANDLE_GAP, y: y + (height - HANDLE_LENGTH) / 2, width: HANDLE_DEPTH, height: HANDLE_LENGTH };
    case 'right': return { x: x - HANDLE_GAP - HANDLE_DEPTH, y: y + (height - HANDLE_LENGTH) / 2, width: HANDLE_DEPTH, height: HANDLE_LENGTH };
  }
}

interface Handle {
  island: Island;
  actor: St.Widget;
  grip: St.Widget;
}

const MOVES = ['notify::allocation', 'notify::translation-x', 'notify::translation-y'];
const onMove = (actor: Clutter.Actor, moved: () => void, tracker: Clutter.Actor) =>
  actor.connectObject(...MOVES.flatMap(signal => [signal, moved]), tracker);

export class Handles {
  private handles: Handle[] = [];
  private readonly ring = new St.Widget({ name: 'kestrel-arrange-focus', style_class: 'kestrel-arrange-focus', visible: false });
  private ringed: Clutter.Actor | null = null;
  private hovered: Handle | null = null;

  constructor(private readonly layer: St.Widget) {
    layer.add_child(this.ring);
  }

  sync(islands: readonly Island[]): void {
    const kept = new Map(this.handles.map(handle => [handle.island, handle]));
    this.handles = islands.map(island => {
      const handle = kept.get(island) ?? this.create(island);
      kept.delete(island);
      return handle;
    });
    for (const handle of kept.values()) this.drop(handle);
    for (const handle of this.handles) this.place(handle);
  }

  get areas(): Box[] {
    return this.handles.map(({ actor }) => ({ x: actor.x, y: actor.y, width: actor.width, height: actor.height }));
  }

  /** Where an island's handle is on the desktop, so what opens beside the island can keep it clear. */
  handleOf(island: Island): Box | null {
    const actor = this.handles.find(shown => shown.island === island)?.actor;
    return actor ? { x: actor.x, y: actor.y, width: actor.width, height: actor.height } : null;
  }

  islandAt(x: number, y: number): Island | null {
    return this.handles.find(({ actor }) => {
      const box = deskBox(actor);
      return x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;
    })?.island ?? null;
  }

  hover(island: Island | null): void {
    const handle = this.handles.find(shown => shown.island === island) ?? null;
    if (handle === this.hovered) return;
    for (const [shown, lit] of [[this.hovered, false], [handle, true]] as const) {
      if (!shown) continue;
      if (lit) shown.actor.add_style_pseudo_class('hover');
      else shown.actor.remove_style_pseudo_class('hover');
    }
    this.hovered = handle;
  }

  focus(actor: Clutter.Actor | null, radius: number): void {
    this.ringed?.disconnectObject(this.ring);
    this.ringed = actor;
    this.ring.visible = !!actor;
    if (!actor) return;
    this.ring.style = `border-radius: ${radius + RING}px;`;
    onMove(actor, () => this.placeRing(), this.ring);
    this.placeRing();
  }

  destroy(): void {
    this.focus(null, 0);
    for (const handle of this.handles) this.drop(handle);
    this.handles = [];
  }

  private drop(handle: Handle): void {
    handle.island.actor.disconnectObject(handle.actor);
    handle.actor.destroy();
  }

  private placeRing(): void {
    const box = deskBox(this.ringed!);
    this.ring.set_position(box.x - RING, box.y - RING);
    this.ring.set_size(box.width + 2 * RING, box.height + 2 * RING);
  }

  private create(island: Island): Handle {
    const actor = new St.Widget({ style_class: 'kestrel-arrange-handle', layout_manager: new Clutter.BinLayout() });
    const grip = new St.Widget({ style_class: 'kestrel-arrange-handle-grip', x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
    actor.add_child(grip);
    this.layer.insert_child_below(actor, this.ring);
    const handle: Handle = { island, actor, grip };
    onMove(island.actor, () => this.place(handle), actor);
    return handle;
  }

  private place(handle: Handle): void {
    const box = handleBox(deskBox(handle.island.actor), handle.island.edge);
    handle.actor.name = `kestrel-arrange-handle-${handle.island.spot}`;
    handle.actor.set_position(Math.round(box.x), Math.round(box.y));
    handle.actor.set_size(box.width, box.height);
    handle.grip.style = handle.island.edge === 'left' || handle.island.edge === 'right'
      ? 'width: 5px; height: 26px;' : 'width: 26px; height: 5px;';
  }
}
