import type Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import Meta from 'gi://Meta';
import Mtk from 'gi://Mtk';

import type { Monitor } from './monitor.js';

export interface ChromeOptions {
  affectsStruts?: boolean;
}

interface TrackedActor {
  actor: Clutter.Actor;
  affectsStruts: boolean;
}

function strutSide(monitor: Monitor, x1: number, y1: number, x2: number, y2: number): Meta.Side | null {
  if (x1 <= monitor.x && x2 >= monitor.x + monitor.width) {
    if (y1 <= monitor.y) return Meta.Side.TOP;
    if (y2 >= monitor.y + monitor.height) return Meta.Side.BOTTOM;
    return null;
  }
  if (y1 <= monitor.y && y2 >= monitor.y + monitor.height) {
    if (x1 <= monitor.x) return Meta.Side.LEFT;
    if (x2 >= monitor.x + monitor.width) return Meta.Side.RIGHT;
    return null;
  }
  if (x1 <= monitor.x) return Meta.Side.LEFT;
  if (y1 <= monitor.y) return Meta.Side.TOP;
  if (x2 >= monitor.x + monitor.width) return Meta.Side.RIGHT;
  if (y2 >= monitor.y + monitor.height) return Meta.Side.BOTTOM;
  return null;
}

/** Where an actor sits on the stage when the interface isn't zoomed or lifted, so struts stay put while it is. */
function restingBox(actor: Clutter.Actor): { x: number; y: number; width: number; height: number } {
  let top = actor;
  while (top.get_parent() && top.get_parent() !== global.stage) top = top.get_parent()!;
  const corner = (x: number, y: number) => {
    const point = top === actor ? new Graphene.Point3D({ x, y, z: 0 }) : actor.apply_relative_transform_to_point(top, new Graphene.Point3D({ x, y, z: 0 }));
    return [point.x + top.x, point.y + top.y];
  };
  const [x1, y1] = corner(0, 0);
  const [x2, y2] = corner(actor.width, actor.height);
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

export class ChromeTracker {
  private readonly trackedActors: TrackedActor[] = [];
  private updateRegionIdle = 0;

  constructor(private readonly monitorForRect: (x: number, y: number, width: number, height: number) => Monitor | null) {}

  track(actor: Clutter.Actor, options: ChromeOptions = {}): void {
    if (this.findActor(actor) !== -1) throw new Error('trying to re-track existing chrome actor');

    const affectsStruts = options.affectsStruts ?? false;
    actor.connectObject('destroy', () => this.untrack(actor), this);
    if (affectsStruts) actor.connectObject('notify::allocation', () => this.queueUpdateRegions(), this);

    this.trackedActors.push({ actor, affectsStruts });
    if (affectsStruts) this.queueUpdateRegions();
  }

  trackDescendant(actor: Clutter.Actor, options: ChromeOptions = {}): void {
    let ancestor = actor.get_parent();
    let index = this.findActor(ancestor);
    while (ancestor && index === -1) {
      ancestor = ancestor.get_parent();
      index = this.findActor(ancestor);
    }

    this.track(actor, { affectsStruts: options.affectsStruts ?? (ancestor !== null && this.trackedActors[index].affectsStruts) });
  }

  untrack(actor: Clutter.Actor): void {
    const i = this.findActor(actor);
    if (i === -1) return;

    const [{ affectsStruts }] = this.trackedActors.splice(i, 1);
    actor.disconnectObject(this);

    if (affectsStruts) this.queueUpdateRegions();
  }

  queueUpdateRegions(): void {
    if (this.updateRegionIdle) return;
    this.updateRegionIdle = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => this.updateRegions());
  }

  updateRegions(): boolean {
    if (this.updateRegionIdle) {
      global.compositor.get_laters().remove(this.updateRegionIdle);
      this.updateRegionIdle = 0;
    }

    const struts = [];
    for (const actorData of this.trackedActors) {
      if (!actorData.affectsStruts) continue;

      const box = restingBox(actorData.actor);
      const monitor = this.monitorForRect(box.x, box.y, box.width, box.height);
      if (!monitor) continue;

      const x = Math.round(box.x);
      const y = Math.round(box.y);
      const w = Math.round(box.width);
      const h = Math.round(box.height);

      const x1 = Math.max(x, 0);
      const x2 = Math.min(x + w, global.screen_width);
      const y1 = Math.max(y, 0);
      const y2 = Math.min(y + h, global.screen_height);

      const side = strutSide(monitor, x1, y1, x2, y2);
      if (side === null) continue;

      const rect = new Mtk.Rectangle({ x: x1, y: y1, width: x2 - x1, height: y2 - y1 });
      const strut = new Meta.Strut();
      strut.rect = rect;
      strut.side = side;
      struts.push(strut);
    }

    const workspaceManager = global.workspace_manager;
    for (let w = 0; w < workspaceManager.n_workspaces; w++)
      workspaceManager.get_workspace_by_index(w)!.set_builtin_struts(struts);

    return GLib.SOURCE_REMOVE;
  }

  private findActor(actor: Clutter.Actor | null): number {
    return this.trackedActors.findIndex(actorData => actorData.actor === actor);
  }
}
