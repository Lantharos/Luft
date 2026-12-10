import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import St from 'gi://St';

import { blurBackdrop } from '../../../../appearance/glass/kestrelGlass.js';
import { Picture } from '../../../../auth/lockScreen/editor/pages/tiles.js';
import type { Monitor } from '../../../../core/stage/layout.js';
import type { ThumbnailBounds } from '../../../../shared/display/thumbnail.js';
import { t } from '../../../../shared/i18n/index.js';
import { scaleFactor } from '../../../widgets/core/sizes.js';
import { deskBox } from '../../lift/lift.js';
import { KESTREL, settingsOf } from '../../look/settings.js';
import type { Editable, Outline } from '../../selection/selection.js';
import { collectionOf, currentWallpaper, stillsIn, thumbnailOf } from '../../wallpapers.js';

export const RADIUS = 15;
const SIZE = { width: 0.42, height: 0.48 };
const CHROME = { width: 232, height: 92 };
const GAP = 12;
const COLUMNS = 3;
const SIDEBAR: [string, string][] = [
  ['user-home-symbolic', 'customise-sample-home'],
  ['user-desktop-symbolic', 'customise-sample-desktop'],
  ['folder-documents-symbolic', 'customise-sample-documents'],
  ['folder-pictures-symbolic', 'customise-sample-title'],
  ['folder-download-symbolic', 'customise-sample-downloads'],
  ['folder-music-symbolic', 'customise-sample-music'],
];
const CHOSEN = 3;
const BUTTONS = ['titlebar-minimize-symbolic', 'titlebar-maximize-symbolic', 'titlebar-close-symbolic'];

export const rounded = () => settingsOf(KESTREL).get_boolean('rounded-window-corners');

/**
 * A window standing in for every app's while customising, laid out like the files app showing the wallpapers. Its
 * title shows the text everything is set in, its chosen place the accent, and its corner knob how round windows are.
 */
export class SampleWindow implements Editable {
  readonly cursor = Clutter.CursorType.INHERIT;
  readonly actor = new St.BoxLayout({ name: 'kestrel-customise-window', style_class: 'kestrel-customise-window', orientation: Clutter.Orientation.VERTICAL, reactive: true });
  readonly title = new St.Label({ style_class: 'kestrel-customise-window-title', text: t('customise-sample-title'), y_align: Clutter.ActorAlign.CENTER, x_expand: true });
  readonly accented: St.Widget[] = [];
  private readonly content = new St.BoxLayout({ style_class: 'kestrel-customise-window-content', orientation: Clutter.Orientation.VERTICAL, x_expand: true });
  private readonly glass: Shell.BlurEffect;

  constructor(private readonly monitor: Monitor) {
    this.glass = blurBackdrop(this.actor, RADIUS, 'windows');
    const titlebar = new St.BoxLayout({ style_class: 'kestrel-customise-window-bar' });
    titlebar.add_child(this.title);
    for (const icon of BUTTONS) titlebar.add_child(new St.Icon({ style_class: 'kestrel-customise-window-button', icon_name: icon, icon_size: 16 }));
    const body = new St.BoxLayout({ style_class: 'kestrel-customise-window-body', y_expand: true });
    body.add_child(this.sidebar());
    this.content.add_child(this.photos());
    body.add_child(this.content);
    this.actor.add_child(titlebar);
    this.actor.add_child(body);
    this.place();
    this.round(rounded() ? RADIUS : 0);
  }

  private sidebar(): St.BoxLayout {
    const sidebar = new St.BoxLayout({ style_class: 'kestrel-customise-window-sidebar', orientation: Clutter.Orientation.VERTICAL });
    SIDEBAR.forEach(([icon, name], index) => {
      const row = new St.BoxLayout({ style_class: 'kestrel-customise-window-row' });
      row.add_child(new St.Icon({ icon_name: icon, icon_size: 16, y_align: Clutter.ActorAlign.CENTER }));
      row.add_child(new St.Label({ text: t(name), y_align: Clutter.ActorAlign.CENTER }));
      if (index === CHOSEN) {
        row.add_style_class_name('kestrel-customise-window-row-chosen');
        this.accented.push(row);
      }
      sidebar.add_child(row);
    });
    return sidebar;
  }

  private photos(): St.Widget {
    const grid = new St.Widget({ layout_manager: new Clutter.GridLayout({ column_spacing: GAP, row_spacing: GAP }), y_expand: true });
    const layout = grid.layout_manager as Clutter.GridLayout;
    const photos = stillsIn(collectionOf(Gio.File.new_for_uri(currentWallpaper()))).slice(0, 2 * COLUMNS);
    const tile = this.tileSize();
    photos.forEach((photo, cell) => {
      const picture = new Picture(tile);
      void thumbnailOf(photo, tile).then(thumbnail => thumbnail && picture.show(thumbnail));
      const item = new St.BoxLayout({ style_class: 'kestrel-customise-window-item', orientation: Clutter.Orientation.VERTICAL });
      item.add_child(picture.actor);
      item.add_child(new St.Label({ style_class: 'kestrel-customise-window-name', text: photo.get_basename()!.replace(/\.[^.]+$/, ''), x_align: Clutter.ActorAlign.CENTER }));
      layout.attach(item, cell % COLUMNS, Math.floor(cell / COLUMNS), 1, 1);
    });
    return grid;
  }

  private tileSize(): ThumbnailBounds {
    const { width, height } = this.monitor;
    const scale = scaleFactor();
    return {
      width: Math.floor((width * SIZE.width / scale - CHROME.width - (COLUMNS - 1) * GAP) / COLUMNS),
      height: Math.floor((height * SIZE.height / scale - CHROME.height - GAP) / 2 - 22),
      radius: 10,
      cover: true,
    };
  }

  private place(): void {
    const { x, y, width, height } = this.monitor;
    this.actor.set_position(Math.round(x + width * 0.2), Math.round(y + height * 0.14));
    this.actor.set_size(Math.round(width * SIZE.width), Math.round(height * SIZE.height));
  }

  round(radius: number): void {
    this.actor.style = `border-radius: ${radius}px;`;
    this.content.style = `border-radius: ${Math.max(0, radius - 6)}px;`;
    this.glass.set_property('corner-radius', radius * scaleFactor());
  }

  outlines(): Outline[] {
    return [];
  }

  hit(x: number, y: number): boolean {
    const { x: left, y: top, width, height } = deskBox(this.actor);
    return x >= left && x < left + width && y >= top && y < top + height;
  }

  click(): void {}

  options(): null {
    return null;
  }
}
