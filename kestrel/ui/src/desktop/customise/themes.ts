import Gio from 'gi://Gio';
import St from 'gi://St';

import { namedChoice, Picture } from '../../auth/lockScreen/editor/pages/tiles.js';
import { isDark } from '../../shared/display/scheme.js';
import { t } from '../../shared/i18n/index.js';
import { allThemes, appliedTheme, applyTheme, pictureOf, type Theme } from './look/themes.js';
import { SaveTheme } from './saveTheme.js';
import type { Options } from './selection/selection.js';
import { thumbnailOf } from './wallpapers.js';

const TILE = { width: 96, height: 60, radius: 10, cover: true };

/** Every theme to put on at once, and keeping how everything looks now as a theme of its own. */
export class ThemeChoices implements Options {
  readonly actor = new St.Bin({ style_class: 'kestrel-customise-themes' });
  private readonly row = new St.BoxLayout({ style_class: 'kestrel-customise-choices' });
  private readonly tiles = new Map<string, St.Button>();
  private listed: Theme[] = [];
  private naming: SaveTheme | null = null;

  constructor() {
    this.list();
  }

  private list(): void {
    this.actor.set_child(this.row);
    this.naming?.actor.destroy();
    this.naming = null;
    this.listed = allThemes();
    this.row.destroy_all_children();
    this.tiles.clear();
    for (const theme of this.listed) {
      const picture = new Picture(TILE);
      const uri = pictureOf(theme, isDark());
      if (uri) void thumbnailOf(Gio.File.new_for_uri(uri), TILE).then(thumbnail => thumbnail && picture.show(thumbnail));
      const tile = namedChoice(picture.actor, theme.name);
      tile.connect('clicked', () => applyTheme(theme));
      this.tiles.set(theme.id, tile);
      this.row.add_child(tile);
    }
    const save = namedChoice(new St.Bin({ style_class: 'kestrel-customise-save', width: TILE.width, height: TILE.height, child: new St.Icon({ icon_name: 'list-add-symbolic', icon_size: 18 }) }),
      t('customise-save-theme'));
    save.connect('clicked', () => this.name());
    this.row.add_child(save);
    this.sync();
  }

  private name(): void {
    this.naming = new SaveTheme(() => this.list());
    this.actor.set_child(this.naming.actor);
    this.naming.focus();
  }

  sync(): void {
    const applied = appliedTheme(this.listed);
    for (const [id, tile] of this.tiles) tile.checked = id === applied?.id;
  }
}
