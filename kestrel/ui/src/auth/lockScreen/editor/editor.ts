import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { styleSurface } from '../../../appearance/glass/kestrelGlass.js';
import * as Main from '../../../core/main.js';
import type { Monitor } from '../../../core/stage/layout.js';
import { askFileChooser } from '../../../shared/dbus/fileChooser.js';
import type { ThumbnailBounds } from '../../../shared/display/thumbnail.js';
import { t } from '../../../shared/i18n/index.js';
import { animateActor, Curve, Duration, glide, Spring } from '../../../shared/motion/motion.js';
import { LookSource, saveLook, settingsLook } from '../look/look.js';
import { PHOTO_TYPES } from '../look/picture.js';
import { Bakery } from './pages/bakery.js';
import { ClockPage } from './pages/clockPage.js';
import { EditorDrawer, type EditorPage, type Tab } from './drawer.js';
import { GlassPage } from './pages/glassPage.js';
import { PicturePage } from './pages/picturePage.js';
import { WidgetsPage } from './pages/widgetsPage.js';
import { LockPreview } from './preview.js';
import { Arranging } from './arranging/arranging.js';
import { TILE_RADIUS } from './pages/tiles.js';

interface ChromeHost {
  addTopChrome(actor: Clutter.Actor): void;
}

const MARGIN = 20;
const GAP = 16;
const TILE_WIDTH = 104;

export class LockEditor {
  private readonly layer = new St.Widget({ name: 'kestrel-lock-editor', style_class: 'kestrel-lock-editor', reactive: true, can_focus: true, opacity: 0, layout_manager: new Clutter.FixedLayout() });
  private readonly monitor: Monitor;
  private readonly draft = new LookSource({ ...settingsLook().look });
  private readonly preview: LockPreview;
  private readonly bakery = new Bakery(this.layer);
  private readonly drawer: EditorDrawer;
  private readonly cancelButton = new St.Button({ style_class: 'kestrel-lock-editor-button', can_focus: true });
  private readonly doneButton = new St.Button({ style_class: 'kestrel-lock-editor-button kestrel-lock-editor-done', can_focus: true });
  private readonly unwatch: () => void;
  private readonly shieldId: number;
  private grab: Clutter.Grab | null;
  private closing = false;

  constructor(host: ChromeHost, private readonly closed: () => void) {
    this.monitor = Main.layoutManager.primaryMonitor!;
    this.layer.set_position(0, 0);
    this.layer.set_size(global.stage.width, global.stage.height);
    host.addTopChrome(this.layer);

    this.preview = new LockPreview(this.draft, this.monitor);
    this.layer.add_child(this.preview.actor);
    new Arranging(this.preview, this.draft);

    this.drawer = new EditorDrawer(() => this.draft.look, tab => this.page(tab));
    this.layer.add_child(this.drawer.actor);
    this.drawer.actor.connect('notify::size', () => this.place());

    for (const [button, label, pressed] of [[this.cancelButton, 'lock-editor-cancel', () => this.cancel()], [this.doneButton, 'lock-editor-done', () => this.finish()]] as const) {
      button.label = t(label);
      styleSurface(button, 999);
      button.connect('clicked', pressed);
      this.layer.add_child(button);
    }

    this.unwatch = this.draft.watch(look => this.drawer.sync(look));
    this.shieldId = Main.screenShield.connect('active-changed', () => this.cancel());
    this.layer.connect('key-press-event', (_actor, event: Clutter.Event) => this.key(event.get_key_symbol()));
    this.grab = Main.pushModal(this.layer, { dismissShell: false });
    this.layer.grab_key_focus();
    this.place();
    this.open();
  }

  private get tile(): ThumbnailBounds {
    return { width: TILE_WIDTH, height: Math.round(TILE_WIDTH * this.monitor.height / this.monitor.width), radius: TILE_RADIUS, cover: true };
  }

  private page(tab: Tab): EditorPage {
    switch (tab) {
    case 'clock': return new ClockPage(this.draft, this.preview.monument.clock);
    case 'glass': return new GlassPage(this.draft, this.bakery, this.tile);
    case 'picture': return new PicturePage(this.draft, this.bakery, this.tile, folder => this.askPicture(folder));
    case 'widgets': return new WidgetsPage(this.draft);
    }
  }

  private key(symbol: number): boolean {
    if (symbol === Clutter.KEY_Escape) this.cancel();
    else if (symbol === Clutter.KEY_Return || symbol === Clutter.KEY_KP_Enter) this.finish();
    else return Clutter.EVENT_PROPAGATE;
    return Clutter.EVENT_STOP;
  }

  private place(): void {
    const { x, y, width, height } = this.monitor;
    const { scaleFactor } = St.ThemeContext.get_for_stage(global.stage);
    const margin = MARGIN * scaleFactor;
    const [, drawerWidth] = this.drawer.actor.get_preferred_width(-1);
    const [, drawerHeight] = this.drawer.actor.get_preferred_height(drawerWidth);
    this.drawer.actor.set_position(Math.round(x + (width - drawerWidth) / 2), Math.round(y + height - margin - drawerHeight));

    const [, buttonHeight] = this.doneButton.get_preferred_height(-1);
    const [, doneWidth] = this.doneButton.get_preferred_width(-1);
    this.cancelButton.set_position(x + margin, y + margin);
    this.doneButton.set_position(x + width - margin - doneWidth, y + margin);

    const top = margin + buttonHeight + GAP * scaleFactor;
    const room = height - top - drawerHeight - margin - GAP * scaleFactor;
    if (!this.closing) this.fit(Math.min(1, room / height, (width - 2 * margin) / width), y + top);
  }

  private fit(scale: number, top: number): void {
    glide(this.preview.actor, { scale_x: scale, scale_y: scale, translation_y: top - this.monitor.y }, Spring.smooth);
  }

  private open(): void {
    animateActor(this.layer, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
  }

  private async askPicture(folder: boolean): Promise<Gio.File | null> {
    Main.popModal(this.grab!);
    this.grab = null;
    this.layer.hide();
    const title = t(folder ? 'lock-editor-choose-folder' : 'lock-editor-choose-photo');
    const [uri] = await askFileChooser('OpenFile', title, folder
      ? { directory: GLib.Variant.new_boolean(true) }
      : { filters: new GLib.Variant('a(sa(us))', [[title, PHOTO_TYPES.map((type): [number, string] => [1, type])]]) });
    if (this.closing) return null;
    this.layer.show();
    this.grab = Main.pushModal(this.layer, { dismissShell: false });
    this.layer.grab_key_focus();
    return uri ? Gio.File.new_for_uri(uri) : null;
  }

  private finish(): void {
    if (this.closing) return;
    saveLook(this.draft.look);
    this.close(true);
  }

  private cancel(): void {
    this.close(false);
  }

  private close(saved: boolean): void {
    if (this.closing) return;
    this.closing = true;
    this.unwatch();
    Main.screenShield.disconnect(this.shieldId);
    if (this.grab) Main.popModal(this.grab);
    this.grab = null;
    this.closed();
    if (saved) this.fit(1, this.monitor.y);
    for (const actor of [this.drawer.actor, this.cancelButton, this.doneButton]) animateActor(actor, { opacity: 0, duration: Duration.quick, curve: Curve.decelerate });
    animateActor(this.layer, {
      opacity: 0,
      delay: saved ? Duration.relaxed : 0,
      duration: Duration.standard,
      curve: Curve.decelerate,
      onStopped: () => this.destroy(),
    });
  }

  private destroy(): void {
    this.bakery.destroy();
    this.drawer.destroy();
    this.layer.destroy();
  }
}
