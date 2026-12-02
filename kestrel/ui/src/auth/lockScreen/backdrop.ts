import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import type { Rgb } from '../../appearance/color.js';
import { FrostedWallpaper, type Frost, type FrostMonitor } from '../../core/stage/background/frost.js';
import * as Main from '../../core/main.js';
import { settingsLook, type LockLook, type LookSource } from './look/look.js';
import { materialFrost } from './look/materials.js';
import { pictureFile } from './look/picture.js';

interface LockBackdropOptions {
  offscreen?: boolean;
  primaryOnly?: boolean;
  look?: LookSource;
  loaded?: () => void;
}

class MonitorBackdrop extends FrostedWallpaper {
  constructor(private readonly display: Clutter.Actor, monitor: FrostMonitor, monitorIndex: number, frost: Frost, picture: Gio.File | null) {
    super(display.get_parent()!, monitor, monitorIndex, frost, texture => display.set_content(Clutter.TextureContent.new_from_texture(texture, null)), { picture });
  }

  override destroy(): void {
    super.destroy();
    this.display.destroy();
  }
}

const shownFrom = (look: LockLook) => `${look.material} ${pictureFile(look)?.get_uri() ?? ''}`;

export class LockBackdrop {
  readonly actor: Clutter.Actor;
  loaded!: Promise<void[]>;
  private readonly interfaceSettings = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
  private readonly offscreen: boolean;
  private readonly primaryOnly: boolean;
  private readonly look: LookSource;
  private readonly onLoaded: () => void;
  private backdrops: MonitorBackdrop[] = [];
  private retiring: MonitorBackdrop[] = [];
  private shown = '';

  constructor({ offscreen = false, primaryOnly = false, look = settingsLook(), loaded = () => {} }: LockBackdropOptions = {}) {
    this.actor = new Clutter.Actor({ opacity: offscreen ? 0 : 255 });
    this.offscreen = offscreen;
    this.primaryOnly = primaryOnly;
    this.look = look;
    this.onLoaded = loaded;

    St.ThemeContext.get_for_stage(global.stage).connectObject('notify::scale-factor', () => this.rebuild(), this.actor);
    Main.layoutManager.connectObject('monitors-changed', () => this.rebuild(), this.actor);
    this.interfaceSettings.connectObject('changed::color-scheme', () => this.rebuild(), this.actor);
    const unwatch = look.watch(changed => {
      if (shownFrom(changed) !== this.shown) this.rebuild();
    });
    this.actor.connect('destroy', () => {
      unwatch();
      this.destroyMonitors();
    });

    this.rebuild();
  }

  get monitors(): readonly MonitorBackdrop[] {
    return this.backdrops;
  }

  get samples(): Rgb[] {
    return this.backdrops[0]?.samples ?? [];
  }

  private destroyMonitors(): void {
    for (const monitor of [...this.backdrops, ...this.retiring]) monitor.destroy();
    this.backdrops = [];
    this.retiring = [];
  }

  private retire(monitors: MonitorBackdrop[]): void {
    const retired = this.retiring.filter(monitor => monitors.includes(monitor));
    this.retiring = this.retiring.filter(monitor => !monitors.includes(monitor));
    for (const monitor of retired) monitor.destroy();
  }

  private rebuild(): void {
    const previous = this.backdrops;
    this.retiring.push(...previous);
    const { look } = this.look;
    this.shown = shownFrom(look);
    const frost = materialFrost(look.material, this.interfaceSettings.get_string('color-scheme') === 'prefer-dark' ? 'dark' : 'light');
    const picture = pictureFile(look);
    const { monitors, primaryIndex } = Main.layoutManager;
    this.backdrops = monitors.flatMap((monitor: FrostMonitor, monitorIndex: number) => {
      if (this.primaryOnly && monitorIndex !== primaryIndex) return [];
      const display = new Clutter.Actor({ x: monitor.x, y: monitor.y, width: monitor.width, height: monitor.height, visible: !this.offscreen });
      this.actor.add_child(display);
      return new MonitorBackdrop(display, monitor, monitorIndex, frost, picture);
    });
    const backdrops = this.backdrops;
    this.loaded = Promise.all(backdrops.map(monitor => monitor.shown));
    void this.loaded.then(() => {
      this.retire(previous);
      if (this.backdrops === backdrops) this.onLoaded();
    });
  }
}
