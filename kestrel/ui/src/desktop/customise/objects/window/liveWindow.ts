import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import type { Monitor } from '../../../../core/stage/layout.js';
import * as Main from '../../../../core/main.js';
import { openSettings } from '../../../../system/settingsPages.js';
import type { GlassHost } from '../../glass/glassChoices.js';
import { deskBox } from '../../lift/lift.js';
import type { Area } from '../../toolbar.js';
import { KESTREL, settingsOf } from '../../look/settings.js';
import { column, footer } from '../../pictures.js';
import { moreButton } from '../../rows.js';
import type { Editable, Options, Outline } from '../../selection/selection.js';

export const RADIUS = 15;
const ROOM = { width: 0.62, height: 0.66 };
const STAND_IN = 'com.lantharos.settings.desktop';

export const rounded = () => settingsOf(KESTREL).get_boolean('rounded-window-corners');

function frontWindow(): Meta.Window | null {
  const workspace = global.workspace_manager.get_active_workspace();
  return global.display.get_tab_list(Meta.TabList.NORMAL, workspace).find(window => !window.minimized && window.get_compositor_private()) ?? null;
}

/**
 * The app in front, drawn live while its window steps aside, so every change shows on a real app. Its corner knob
 * says how round windows are, and picking it chooses the glass windows are made of. When no app is open, Settings opens out of sight to stand in,
 * sized to the room it's drawn in so it shows at its own size, and closes again after.
 */
export class LiveWindow implements Editable {
  readonly cursor = Clutter.CursorType.INHERIT;
  readonly actor = new Clutter.Actor({ name: 'kestrel-customise-window', reactive: true, visible: false });
  private readonly clone = new Clutter.Clone();
  private window: Meta.Window | null = null;
  private standingIn = false;
  private letMove = () => {};
  private closed = false;

  constructor(private readonly monitor: Monitor, private readonly glass: GlassHost) {
    this.actor.add_child(this.clone);
    const front = frontWindow();
    if (front) this.follow(front);
    else this.standIn();
  }

  private standIn(): void {
    const app = Shell.AppSystem.get_default().lookup_app(STAND_IN);
    if (!app) return;
    const [running] = app.get_windows();
    if (running) {
      this.follow(running);
      return;
    }
    this.standingIn = app.state === Shell.AppState.STOPPED;
    const watching = app.connect('windows-changed', () => {
      const [window] = app.get_windows();
      if (!window) return;
      app.disconnect(watching);
      if (this.standingIn) {
        const source = window.get_compositor_private() as Meta.WindowActor;
        const release = Main.wm.keepStill(source);
        this.letMove = release;
        window.connect('unmanaged', release);
        source.opacity = 0;
        source.connectObject('first-frame', () => this.fit(window), this.actor);
      }
      if (this.closed && this.standingIn) window.delete(global.get_current_time());
      else if (!this.closed) this.follow(window);
    });
    if (this.standingIn) openSettings();
  }

  private follow(window: Meta.Window): void {
    const source = window.get_compositor_private() as Meta.WindowActor;
    this.window = window;
    this.clone.source = source;
    this.actor.visible = true;
    source.connectObject('notify::size', () => this.place(), this.actor);
    window.connectObject('unmanaged', () => (this.actor.visible = false), this.actor);
    this.place();
  }

  private get room(): { width: number; height: number } {
    return { width: Math.round(this.monitor.width * ROOM.width), height: Math.round(this.monitor.height * ROOM.height) };
  }

  private fit(window: Meta.Window): void {
    if (window.is_maximized()) window.unmaximize();
    const { x, y } = window.get_frame_rect();
    window.move_resize_frame(false, x, y, this.room.width, this.room.height);
  }

  /** Leaves Settings open once customising ends, when it was only standing in. */
  keepStandIn(): void {
    if (!this.standingIn || !this.window) return;
    this.standingIn = false;
    this.letMove();
    (this.window.get_compositor_private() as Meta.WindowActor).opacity = 255;
  }

  close(): void {
    this.closed = true;
    if (this.standingIn) this.window?.delete(global.get_current_time());
  }

  private place(): void {
    const window = this.window!;
    const frame = window.get_frame_rect();
    const buffer = window.get_buffer_rect();
    const { x, y, width, height } = this.monitor;
    const scale = Math.min(1, this.room.width / frame.width, this.room.height / frame.height);
    this.actor.set_position(Math.round(x + width * 0.2), Math.round(y + height * 0.12));
    this.actor.set_size(Math.round(frame.width * scale), Math.round(frame.height * scale));
    this.clone.set_position(Math.round((buffer.x - frame.x) * scale), Math.round((buffer.y - frame.y) * scale));
    this.clone.set_size(Math.round(buffer.width * scale), Math.round(buffer.height * scale));
  }

  outlines(): Outline[] {
    return [];
  }

  anchor(): Area {
    return deskBox(this.actor);
  }

  hit(x: number, y: number): boolean {
    if (!this.actor.visible) return false;
    const { x: left, y: top, width, height } = deskBox(this.actor);
    return x >= left && x < left + width && y >= top && y < top + height;
  }

  options(): Options {
    const glass = this.glass.choices('windows');
    return { actor: column(glass.actor, footer(moreButton(() => this.glass.more()))), sync: () => glass.sync() };
  }
}
