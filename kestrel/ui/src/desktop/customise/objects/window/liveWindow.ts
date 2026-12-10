import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';

import type { Monitor } from '../../../../core/stage/layout.js';
import { deskBox } from '../../lift/lift.js';
import { KESTREL, settingsOf } from '../../look/settings.js';
import type { Editable, Outline } from '../../selection/selection.js';

export const RADIUS = 15;
const ROOM = { width: 0.42, height: 0.5 };

export const rounded = () => settingsOf(KESTREL).get_boolean('rounded-window-corners');

function frontWindow(): Meta.Window | null {
  const workspace = global.workspace_manager.get_active_workspace();
  return global.display.get_tab_list(Meta.TabList.NORMAL, workspace).find(window => !window.minimized && window.get_compositor_private()) ?? null;
}

/**
 * The app in front, drawn live while its window steps aside, so every change shows on a real app. Its corner knob
 * says how round windows are. When no app is open there is nothing to show.
 */
export class LiveWindow implements Editable {
  readonly cursor = Clutter.CursorType.INHERIT;
  readonly actor = new Clutter.Actor({ name: 'kestrel-customise-window', reactive: true });
  readonly window = frontWindow();
  private readonly clone: Clutter.Clone | null = null;

  constructor(private readonly monitor: Monitor) {
    const source = this.window?.get_compositor_private() as Meta.WindowActor | null;
    this.actor.visible = !!source;
    if (!source) return;
    this.clone = new Clutter.Clone({ source });
    this.actor.add_child(this.clone);
    source.connectObject('notify::size', () => this.place(), this.actor);
    this.window!.connectObject('unmanaged', () => (this.actor.visible = false), this.actor);
    this.place();
  }

  private place(): void {
    const window = this.window!;
    const frame = window.get_frame_rect();
    const buffer = window.get_buffer_rect();
    const { x, y, width, height } = this.monitor;
    const scale = Math.min(1, width * ROOM.width / frame.width, height * ROOM.height / frame.height);
    this.actor.set_position(Math.round(x + width * 0.2), Math.round(y + height * 0.12));
    this.actor.set_size(Math.round(frame.width * scale), Math.round(frame.height * scale));
    this.clone!.set_position(Math.round((buffer.x - frame.x) * scale), Math.round((buffer.y - frame.y) * scale));
    this.clone!.set_size(Math.round(buffer.width * scale), Math.round(buffer.height * scale));
  }

  outlines(): Outline[] {
    return [];
  }

  hit(x: number, y: number): boolean {
    if (!this.actor.visible) return false;
    const { x: left, y: top, width, height } = deskBox(this.actor);
    return x >= left && x < left + width && y >= top && y < top + height;
  }

  click(): void {}

  options(): null {
    return null;
  }
}
