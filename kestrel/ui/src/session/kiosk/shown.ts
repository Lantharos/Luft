import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';

import { launchContext } from '../../shared/apps/launch.js';
import type { Kiosk } from '../../system/policy.js';

const RELAUNCH_AFTER = 250;
const RETRY_AFTER = 3000;
const SHORTEST_RUN = 3000;
const BROWSER = '/usr/share/luft/preinstall/net.imput.helium.AppImage';
const BROWSER_FLAGS = ['--kiosk', '--incognito', '--no-first-run', '--noerrdialogs', '--disable-session-crashed-bubble'];

/** Starts a program and calls back once it has exited. */
function started(argv: string[], exited: () => void): void {
  const [, pid] = GLib.spawn_async(null, argv, null, GLib.SpawnFlags.DO_NOT_REAP_CHILD, null);
  watch(pid!, exited);
}

function watch(pid: number, exited: () => void): void {
  GLib.child_watch_add(GLib.PRIORITY_DEFAULT, pid, () => {
    GLib.spawn_close_pid(pid);
    exited();
  });
}

/** Opens an app by its app ID and calls back once the program it started has exited. */
export function openApp(id: string, exited: () => void): void {
  const app = GioUnix.DesktopAppInfo.new(`${id}.desktop`);
  if (!app) throw new Error(`There's no app called ${id}`);
  app.launch_uris_as_manager([], launchContext(app), GLib.SpawnFlags.SEARCH_PATH | GLib.SpawnFlags.DO_NOT_REAP_CHILD, null, (_app, pid) => watch(pid, exited));
}

/**
 * Keeps what the kiosk shows open and full screen: its app, or the browser on its site, opened
 * again moments after it closes or crashes.
 */
export class Shown {
  private running = false;
  private openedAt = 0;
  private relaunch = 0;
  private readonly created: number;
  fullscreen = true;

  constructor(private readonly kiosk: Kiosk) {
    this.created = global.display.connect('window-created', (_display, window: Meta.Window) => this.arrived(window));
    this.open();
  }

  private open(): void {
    this.running = true;
    this.openedAt = GLib.get_monotonic_time();
    const exited = () => {
      this.running = false;
      this.schedule();
    };
    try {
      if (this.kiosk.site) started([BROWSER, ...BROWSER_FLAGS, this.kiosk.site], exited);
      else openApp(this.kiosk.app!, exited);
    } catch (error) {
      logError(error as Error, 'Couldn\'t open the kiosk');
      exited();
    }
  }

  private windowsOpen(): boolean {
    return global.display.list_all_windows().some(window => window.get_window_type() === Meta.WindowType.NORMAL);
  }

  /** Opens it again a moment after it closes, or a little later when it couldn't even start. */
  private schedule(): void {
    if (this.relaunch) return;
    const ran = (GLib.get_monotonic_time() - this.openedAt) / 1000;
    this.relaunch = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ran < SHORTEST_RUN ? RETRY_AFTER : RELAUNCH_AFTER, () => {
      this.relaunch = 0;
      if (!this.running && !this.windowsOpen()) this.open();
      return GLib.SOURCE_REMOVE;
    });
  }

  private arrived(window: Meta.Window): void {
    window.connect('unmanaged', () => this.schedule());
    if (window.get_window_type() !== Meta.WindowType.NORMAL || window.get_transient_for() || !this.fullscreen) return;
    const keep = () => {
      if (!window.fullscreen && this.fullscreen) window.make_fullscreen();
    };
    window.connect('shown', keep);
    window.connect('notify::fullscreen', keep);
  }

  destroy(): void {
    global.display.disconnect(this.created);
    if (this.relaunch) GLib.source_remove(this.relaunch);
  }
}
