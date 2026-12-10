import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import type { Monitor } from '../../../core/stage/layout.js';
import { askFileChooser } from '../../../shared/dbus/fileChooser.js';
import type { ThumbnailBounds } from '../../../shared/display/thumbnail.js';
import { t } from '../../../shared/i18n/index.js';
import { animateActor, Curve, Duration } from '../../../shared/motion/motion.js';
import { LookSource, saveLook, settingsLook } from '../look/look.js';
import { PHOTO_TYPES } from '../look/picture.js';
import { PARTS, type Part } from '../look/places.js';
import { Bakery } from './pages/bakery.js';
import { ClockPage } from './pages/clockPage.js';
import { EditorDrawer, type EditorPage, type Tab } from './drawer.js';
import { GlassPage } from './pages/glassPage.js';
import { PicturePage } from './pages/picturePage.js';
import { WidgetsPage } from './pages/widgetsPage.js';
import { LockPreview } from './preview.js';
import { Arranging } from './arranging/arranging.js';
import { TILE_RADIUS } from './pages/tiles.js';

export interface LockEditorHost {
  readonly parent: Clutter.Actor;
  readonly monitor: Monitor;
  stepAside(): () => void;
  pageChanged(): void;
}

const TILE_WIDTH = 104;
const TAB_OF: Record<Part, Tab> = { clock: 'clock', widgets: 'widgets', signIn: 'glass' };

/** The lock screen while customising: a live preview filling the screen to arrange, and tabs for its clock, glass, picture and widgets. */
export class LockEditor {
  readonly layer = new St.Widget({ name: 'kestrel-lock-editor', style_class: 'kestrel-lock-editor', reactive: true, opacity: 0, layout_manager: new Clutter.FixedLayout() });
  private readonly monitor: Monitor;
  private readonly draft = new LookSource({ ...settingsLook().look });
  private readonly preview: LockPreview;
  private readonly bakery = new Bakery(this.layer);
  readonly drawer: EditorDrawer;
  private readonly unwatch: () => void;
  private closing = false;

  constructor(private readonly host: LockEditorHost) {
    this.monitor = host.monitor;
    this.layer.set_position(0, 0);
    this.layer.set_size(global.stage.width, global.stage.height);
    host.parent.add_child(this.layer);

    this.preview = new LockPreview(this.draft, this.monitor);
    this.layer.add_child(this.preview.actor);
    const arranging = new Arranging(this.preview, this.draft, part => this.drawer.toggle(TAB_OF[part]));

    this.drawer = new EditorDrawer(() => this.draft.look, tab => this.page(tab), () => {
      arranging.select(PARTS.find(part => TAB_OF[part] === this.drawer.open) ?? null);
      host.pageChanged();
    });

    this.unwatch = this.draft.watch(look => this.drawer.sync(look));
    animateActor(this.layer, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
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

  private async askPicture(folder: boolean): Promise<Gio.File | null> {
    const resume = this.host.stepAside();
    const title = t(folder ? 'lock-editor-choose-folder' : 'lock-editor-choose-photo');
    const [uri] = await askFileChooser('OpenFile', title, folder
      ? { directory: GLib.Variant.new_boolean(true) }
      : { filters: new GLib.Variant('a(sa(us))', [[title, PHOTO_TYPES.map((type): [number, string] => [1, type])]]) });
    if (this.closing) return null;
    resume();
    return uri ? Gio.File.new_for_uri(uri) : null;
  }

  finish(): void {
    saveLook(this.draft.look);
  }

  close(): void {
    if (this.closing) return;
    this.closing = true;
    this.unwatch();
    animateActor(this.layer, { opacity: 0, duration: Duration.quick, curve: Curve.decelerate, onStopped: () => this.destroy() });
  }

  private destroy(): void {
    this.bakery.destroy();
    this.drawer.destroy();
    this.layer.destroy();
  }
}
