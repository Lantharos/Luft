import type Cogl from 'gi://Cogl';
import St from 'gi://St';

import * as Main from '../../main.js';
import { FrostedWallpaper, type Frost, type FrostMonitor } from './frost.js';

export type FrostKind = 'blurred' | 'wide' | 'clear';

export const FROSTS: Record<FrostKind, Frost> = {
  blurred: { name: 'frosted', radius: 30, downscale: 4, brightness: 1, saturation: 1, wash: null, fluted: false },
  wide: { name: 'wide', radius: 300, downscale: 32, brightness: 1, saturation: 1, wash: null, fluted: false },
  clear: { name: 'clear', radius: 0, downscale: 2, brightness: 1, saturation: 1, wash: null, fluted: false },
};

export interface WallpaperPiece {
  monitor: FrostMonitor;
  texture: Cogl.Texture;
}

class MonitorFrost {
  texture: Cogl.Texture | null = null;
  readonly wallpaper: FrostedWallpaper;
  readonly ready: Promise<void>;

  constructor(readonly monitor: FrostMonitor, monitorIndex: number, frost: Frost, changed: (monitor: MonitorFrost) => void) {
    const { promise, resolve } = Promise.withResolvers<void>();
    this.ready = promise;
    this.wallpaper = new FrostedWallpaper(global.stage, monitor, monitorIndex, frost, texture => {
      this.texture = texture;
      resolve();
      changed(this);
    });
  }

  destroy(): void {
    this.wallpaper.destroy();
  }
}

export class WallpaperFrost {
  private monitors: MonitorFrost[] = [];
  private incoming: MonitorFrost[] = [];
  private readonly theme = St.ThemeContext.get_for_stage(global.stage);
  private readonly signals: [{ disconnect(id: number): void }, number][];

  constructor(private frost: Frost, private readonly changed: () => void) {
    this.signals = [
      [this.theme, this.theme.connect('notify::scale-factor', () => this.rebuild())],
      [Main.layoutManager, Main.layoutManager.connect('monitors-changed', () => this.rebuild())],
    ];
    this.rebuild();
  }

  get pieces(): WallpaperPiece[] {
    return this.monitors.flatMap(({ monitor, texture }) => texture ? [{ monitor, texture }] : []);
  }

  /** Blurs the wallpaper again with another frost, keeping the current pieces until the new ones are ready. */
  refrost(frost: Frost): void {
    if (frost.radius === this.frost.radius) return;
    this.frost = frost;
    this.rebuild();
  }

  private rebuild(): void {
    for (const monitor of this.incoming) monitor.destroy();
    const frost = this.frost;
    const incoming = Main.layoutManager.monitors.map((monitor: FrostMonitor, index: number) =>
      new MonitorFrost(monitor, index, frost, changed => this.monitors.includes(changed) && this.changed()));
    this.incoming = incoming;
    void Promise.all(incoming.map(monitor => monitor.ready)).then(() => {
      if (this.incoming !== incoming) return;
      for (const monitor of this.monitors) monitor.destroy();
      this.monitors = incoming;
      this.incoming = [];
      this.changed();
    });
  }

  destroy(): void {
    for (const [source, id] of this.signals) source.disconnect(id);
    for (const monitor of [...this.monitors, ...this.incoming]) monitor.destroy();
    this.monitors = [];
    this.incoming = [];
  }
}
