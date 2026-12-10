import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import { Picture, Segments, choice, namedChoice } from '../../auth/lockScreen/editor/pages/tiles.js';
import { NAMED_ACCENTS, toHex } from '../../appearance/color.js';
import { isDark } from '../../shared/display/scheme.js';
import { t } from '../../shared/i18n/index.js';
import { allThemes, appliedTheme, applyTheme, pictureOf, type Theme } from './look/themes.js';
import { batch, INTERFACE, KESTREL, settingsOf } from './look/settings.js';
import { separator } from './toolbar.js';
import { currentWallpaper, thumbnailOf } from './wallpapers.js';

const THEME_TILE = { width: 64, height: 40, radius: 9, cover: true };
const SWATCH = { width: 22, height: 22, radius: 11, cover: true };
const ACCENTS = NAMED_ACCENTS.map(([, rgb]) => toHex(rgb));

type Scheme = 'light' | 'dark';
type Corners = 'round' | 'square';

/** Everything about the look that isn't on the screen to click: the themes, light or dark, the accent and the corners. */
export class LookTools {
  readonly tools: Clutter.Actor[];
  private readonly themes = new St.BoxLayout({ style_class: 'kestrel-customise-group' });
  private readonly accents = new St.BoxLayout({ style_class: 'kestrel-customise-group kestrel-customise-accents', y_align: Clutter.ActorAlign.CENTER });
  private readonly kestrel = settingsOf(KESTREL);
  private readonly scheme = new Segments<Scheme>([{ value: 'light', label: t('customise-light') }, { value: 'dark', label: t('customise-dark') }], scheme => {
    this.kestrel.set_string('dark-schedule', 'off');
    settingsOf(INTERFACE).set_string('color-scheme', scheme === 'dark' ? 'prefer-dark' : 'default');
  });
  private readonly corners = new Segments<Corners>([{ value: 'round', label: t('customise-round') }, { value: 'square', label: t('customise-square') }],
    corners => this.kestrel.set_boolean('rounded-window-corners', corners === 'round'));
  private readonly themeTiles = new Map<string, St.Button>();
  private readonly swatches = new Map<string, St.Button>();
  private shownWallpaper = '';
  private listed: Theme[] = [];

  constructor(private readonly saveTheme: () => void) {
    for (const segments of [this.scheme, this.corners]) segments.actor.y_align = Clutter.ActorAlign.CENTER;
    this.tools = [this.themes, separator(), this.scheme.actor, this.accents, this.corners.actor];
    this.listThemes();
    this.listAccents();
    this.sync();
  }

  private listThemes(): void {
    this.listed = allThemes();
    this.themes.destroy_all_children();
    this.themeTiles.clear();
    for (const theme of this.listed) {
      const picture = new Picture(THEME_TILE);
      const uri = pictureOf(theme, isDark());
      if (uri) void thumbnailOf(Gio.File.new_for_uri(uri), THEME_TILE).then(thumbnail => thumbnail && picture.show(thumbnail));
      const tile = namedChoice(picture.actor, theme.name);
      tile.connect('clicked', () => applyTheme(theme));
      this.themeTiles.set(theme.id, tile);
      this.themes.add_child(tile);
    }
    const save = namedChoice(new St.Bin({ style_class: 'kestrel-customise-save', width: THEME_TILE.width, height: THEME_TILE.height, child: new St.Icon({ icon_name: 'list-add-symbolic', icon_size: 18 }) }), t('customise-save-theme'));
    save.connect('clicked', () => this.saveTheme());
    this.themes.add_child(save);
  }

  refreshThemes(): void {
    this.listThemes();
    this.sync();
  }

  private listAccents(): void {
    const wallpaper = choice(new St.Widget({ width: SWATCH.width, height: SWATCH.height }), 'kestrel-lock-swatch');
    wallpaper.accessible_name = t('customise-accent-wallpaper');
    wallpaper.connect('clicked', () => this.kestrel.set_string('accent', 'wallpaper'));
    this.swatches.set('wallpaper', wallpaper);
    this.accents.add_child(wallpaper);
    for (const color of ['white', ...ACCENTS]) {
      const swatch = new St.Button({ style_class: 'kestrel-lock-swatch', can_focus: true, accessible_name: color,
        child: new St.Widget({ style_class: 'kestrel-lock-swatch-fill', style: `background-color: ${color === 'white' ? '#ffffff' : color};` }) });
      swatch.connect('clicked', () => {
        if (color === 'white') {
          this.kestrel.set_string('accent', 'white');
          return;
        }
        batch(KESTREL, kestrel => {
          kestrel.set_string('accent-color', color);
          kestrel.set_string('accent', 'custom');
        });
      });
      this.swatches.set(color, swatch);
      this.accents.add_child(swatch);
    }
  }

  private syncWallpaperSwatch(): void {
    const uri = currentWallpaper();
    if (uri === this.shownWallpaper || !uri) return;
    this.shownWallpaper = uri;
    const picture = new Picture(SWATCH);
    this.swatches.get('wallpaper')!.set_child(picture.actor);
    void thumbnailOf(Gio.File.new_for_uri(uri), SWATCH).then(thumbnail => thumbnail && picture.show(thumbnail));
  }

  sync(): void {
    const applied = appliedTheme(this.listed);
    for (const [id, tile] of this.themeTiles) tile.checked = id === applied?.id;
    this.scheme.sync(isDark() ? 'dark' : 'light');
    this.corners.sync(this.kestrel.get_boolean('rounded-window-corners') ? 'round' : 'square');
    const accent = this.kestrel.get_string('accent');
    const color = this.kestrel.get_string('accent-color').toLowerCase();
    for (const [key, swatch] of this.swatches) swatch.checked = key === accent || (accent === 'custom' && key === color);
    this.syncWallpaperSwatch();
  }
}
