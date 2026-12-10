import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import St from 'gi://St';

import { blurBackdrop } from '../../../appearance/glass/kestrelGlass.js';
import { Picture } from '../../../auth/lockScreen/editor/pages/tiles.js';
import type { Monitor } from '../../../core/stage/layout.js';
import type { ThumbnailBounds } from '../../../shared/display/thumbnail.js';
import { t } from '../../../shared/i18n/index.js';
import { scaleFactor } from '../../widgets/core/sizes.js';
import { deskBox } from '../lift/lift.js';
import { KESTREL, settingsOf } from '../look/settings.js';
import { Choices, column } from '../pictures.js';
import type { Editable, Gesture, Options, Outline, Shown } from '../selection/selection.js';
import { collectionOf, currentWallpaper, stillsIn, thumbnailOf } from '../wallpapers.js';

const RADIUS = 15;
const SIZE = { width: 0.4, height: 0.46 };
const CHROME = { width: 206, height: 112 };
const GAP = 10;
const KNOB = 22;
const SIDEBAR_ROWS = ['user-home-symbolic', 'folder-pictures-symbolic', 'folder-music-symbolic', 'folder-download-symbolic'];
const BUTTONS = ['titlebar-minimize-symbolic', 'titlebar-maximize-symbolic', 'titlebar-close-symbolic'];

type Corners = 'round' | 'square';

const rounded = () => settingsOf(KESTREL).get_boolean('rounded-window-corners');

function cornerPicture(corners: Corners): St.Widget {
  return new St.Bin({ style_class: 'kestrel-customise-corner-frame', child: new St.Widget({ style_class: `kestrel-customise-corner kestrel-customise-corner-${corners}` }) });
}

/**
 * A window standing in for every app's while customising: its corner is pulled round or square, and its title and
 * switches show the text and accent everything else gets.
 */
export class SampleWindow implements Editable {
  readonly cursor = Clutter.CursorType.POINTER;
  readonly actor = new St.BoxLayout({ name: 'kestrel-customise-window', style_class: 'kestrel-customise-window', orientation: Clutter.Orientation.VERTICAL, reactive: true });
  readonly title = new St.Label({ style_class: 'kestrel-customise-window-title', text: t('customise-sample-title'), y_align: Clutter.ActorAlign.CENTER, x_expand: true });
  readonly accented: St.Widget[];
  private readonly knob = new St.Widget({ name: 'kestrel-customise-corner-knob', style_class: 'kestrel-customise-knob', reactive: true, visible: false });
  private readonly glass: Shell.BlurEffect;
  private radius = rounded() ? RADIUS : 0;

  constructor(private readonly monitor: Monitor) {
    this.glass = blurBackdrop(this.actor, RADIUS, 'windows');
    const titlebar = new St.BoxLayout({ style_class: 'kestrel-customise-window-bar' });
    titlebar.add_child(this.title);
    for (const icon of BUTTONS) titlebar.add_child(new St.Icon({ style_class: 'kestrel-customise-window-button', icon_name: icon, icon_size: 16 }));
    const body = new St.BoxLayout({ style_class: 'kestrel-customise-window-body', y_expand: true });
    const sidebar = new St.BoxLayout({ style_class: 'kestrel-customise-window-sidebar', orientation: Clutter.Orientation.VERTICAL });
    SIDEBAR_ROWS.forEach((icon, index) => {
      const row = new St.BoxLayout({ style_class: `kestrel-customise-window-row${index === 1 ? ' kestrel-customise-window-row-chosen' : ''}` });
      row.add_child(new St.Icon({ icon_name: icon, icon_size: 16 }));
      row.add_child(new St.Widget({ style_class: 'kestrel-customise-window-line', x_expand: true, y_align: Clutter.ActorAlign.CENTER }));
      sidebar.add_child(row);
    });
    const content = new St.BoxLayout({ style_class: 'kestrel-customise-window-content', orientation: Clutter.Orientation.VERTICAL, x_expand: true });
    const grid = new St.Widget({ layout_manager: new Clutter.GridLayout({ column_spacing: GAP, row_spacing: GAP }), y_expand: true });
    const layout = grid.layout_manager as Clutter.GridLayout;
    const photos = stillsIn(collectionOf(Gio.File.new_for_uri(currentWallpaper())));
    const tile = this.tileSize();
    for (let cell = 0; cell < 6; cell++) {
      const picture = new Picture(tile);
      if (photos[cell]) void thumbnailOf(photos[cell], tile).then(thumbnail => thumbnail && picture.show(thumbnail));
      layout.attach(picture.actor, cell % 3, Math.floor(cell / 3), 1, 1);
    }
    const controls = new St.BoxLayout({ style_class: 'kestrel-customise-window-controls' });
    const toggle = new St.Widget({ style_class: 'kestrel-customise-window-switch', layout_manager: new Clutter.BinLayout() });
    toggle.add_child(new St.Widget({ style_class: 'kestrel-customise-window-switch-knob', x_align: Clutter.ActorAlign.END, y_align: Clutter.ActorAlign.CENTER }));
    const button = new St.Widget({ style_class: 'kestrel-customise-window-action', x_align: Clutter.ActorAlign.END, x_expand: true });
    controls.add_child(toggle);
    controls.add_child(button);
    content.add_child(grid);
    content.add_child(controls);
    body.add_child(sidebar);
    body.add_child(content);
    this.actor.add_child(titlebar);
    this.actor.add_child(body);
    this.accented = [toggle, button];
    this.place();
    this.round(this.radius);
  }

  private tileSize(): ThumbnailBounds {
    const { width, height } = this.monitor;
    const scale = scaleFactor();
    return {
      width: Math.floor((width * SIZE.width / scale - CHROME.width - 2 * GAP) / 3),
      height: Math.floor((height * SIZE.height / scale - CHROME.height - GAP) / 2),
      radius: 12,
      cover: true,
    };
  }

  get parts(): Clutter.Actor[] {
    return [this.actor, this.knob];
  }

  private place(): void {
    const { x, y, width, height } = this.monitor;
    this.actor.set_position(Math.round(x + width * 0.16), Math.round(y + height * 0.16));
    this.actor.set_size(Math.round(width * SIZE.width), Math.round(height * SIZE.height));
  }

  private round(radius: number): void {
    this.radius = radius;
    this.actor.style = `border-radius: ${radius}px;`;
    this.glass.set_property('corner-radius', radius * scaleFactor());
    this.placeKnob();
  }

  private placeKnob(): void {
    const size = KNOB * scaleFactor();
    const inset = this.radius * scaleFactor() * 0.3;
    this.knob.set_size(size, size);
    this.knob.set_position(Math.round(this.actor.x + inset - size / 2), Math.round(this.actor.y + inset - size / 2));
  }

  outlines(): Outline[] {
    return [{ area: deskBox(this.actor), radius: this.radius }];
  }

  hit(x: number, y: number, source: Clutter.Actor | null): boolean {
    if (source === this.knob) return true;
    const { x: left, y: top, width, height } = deskBox(this.actor);
    return x >= left && x < left + width && y >= top && y < top + height;
  }

  show(shown: Shown): void {
    this.knob.visible = shown === 'selected';
  }

  grab(fromX: number, fromY: number, source: Clutter.Actor | null): Gesture | null {
    if (source !== this.knob) return null;
    const start = this.radius;
    const clamp = (value: number) => Math.max(0, Math.min(RADIUS, value));
    return {
      follow: (x, y) => this.round(clamp(start + ((x - fromX) + (y - fromY)) / 2 / scaleFactor())),
      end: () => {
        const round = this.radius >= RADIUS / 2;
        this.round(round ? RADIUS : 0);
        if (round !== rounded()) settingsOf(KESTREL).set_boolean('rounded-window-corners', round);
      },
    };
  }

  options(): Options {
    const corners = new Choices<Corners>((['round', 'square'] as const).map(corners => [corners, cornerPicture(corners), t(`customise-${corners}`)]),
      corners => settingsOf(KESTREL).set_boolean('rounded-window-corners', corners === 'round'));
    const sync = () => corners.sync(rounded() ? 'round' : 'square');
    sync();
    return { actor: column(corners.actor), sync };
  }

  sync(): void {
    const radius = rounded() ? RADIUS : 0;
    if (radius !== this.radius) this.round(radius);
  }
}
