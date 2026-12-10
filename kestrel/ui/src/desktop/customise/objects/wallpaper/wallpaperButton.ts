import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import { Picture } from '../../../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../../../shared/i18n/index.js';
import { currentWallpaper, thumbnailOf } from '../../wallpapers.js';

const BOUNDS = { width: 76, height: 48, radius: 10, cover: true };

/** The picture of today's wallpaper in the editor's corner, which opens the wallpaper's options. */
export class WallpaperButton {
  readonly actor: St.Button;
  private shown = '';

  constructor(pressed: () => void) {
    this.actor = new St.Button({ name: 'kestrel-customise-wallpaper', style_class: 'kestrel-customise-wallpaper', can_focus: true,
      accessible_name: t('customise-wallpaper'), child: new Picture(BOUNDS).actor, y_align: Clutter.ActorAlign.CENTER });
    this.actor.connect('clicked', pressed);
    this.sync();
  }

  sync(): void {
    const uri = currentWallpaper();
    if (!uri || uri === this.shown) return;
    this.shown = uri;
    const picture = new Picture(BOUNDS);
    void thumbnailOf(Gio.File.new_for_uri(uri), BOUNDS).then(thumbnail => {
      if (!thumbnail || this.shown !== uri) return;
      picture.show(thumbnail);
      this.actor.set_child(picture.actor);
    });
  }
}
