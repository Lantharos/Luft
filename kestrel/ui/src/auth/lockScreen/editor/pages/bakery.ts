import type Clutter from 'gi://Clutter';
import type Gio from 'gi://Gio';

import * as Main from '../../../../core/main.js';
import { FrostedWallpaper, type Frost } from '../../../../core/stage/background/frost.js';
import { thumbnailOf, type Thumbnail, type ThumbnailBounds } from '../../../../shared/display/thumbnail.js';

export class Bakery {
  private readonly baking = new Set<FrostedWallpaper>();

  constructor(private readonly parent: Clutter.Actor) {}

  bake(frost: Frost, picture: Gio.File | null, bounds: ThumbnailBounds, done: (thumbnail: Thumbnail) => void): () => void {
    const { primaryIndex, primaryMonitor } = Main.layoutManager;
    const wallpaper: FrostedWallpaper = new FrostedWallpaper(this.parent, primaryMonitor!, primaryIndex, frost, texture => {
      done(thumbnailOf(texture, bounds));
      void Promise.resolve().then(() => this.stop(wallpaper));
    }, { picture, remembered: false });
    this.baking.add(wallpaper);
    return () => this.stop(wallpaper);
  }

  private stop(wallpaper: FrostedWallpaper): void {
    if (!this.baking.delete(wallpaper)) return;
    wallpaper.destroy();
  }

  destroy(): void {
    for (const wallpaper of [...this.baking]) this.stop(wallpaper);
  }
}
