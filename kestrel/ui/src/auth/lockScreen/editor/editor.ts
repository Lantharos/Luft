import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import type { Monitor } from '../../../core/stage/layout.js';
import { askFileChooser } from '../../../shared/dbus/fileChooser.js';
import { isDark } from '../../../shared/display/scheme.js';
import type { ThumbnailBounds } from '../../../shared/display/thumbnail.js';
import { t } from '../../../shared/i18n/index.js';
import { animateActor, Curve, Duration } from '../../../shared/motion/motion.js';
import type { Rect } from '../../monument/arrangement.js';
import { LookSource, saveLook, settingsLook, type LockLook } from '../look/look.js';
import { materialFrost } from '../look/materials.js';
import { PHOTO_TYPES, pictureFile } from '../look/picture.js';
import type { Part } from '../look/places.js';
import { Arranging } from './arranging/arranging.js';
import { Bakery } from './pages/bakery.js';
import { ClockPage } from './pages/clockPage.js';
import { GlassPage } from './pages/glassPage.js';
import { PicturePage } from './pages/picturePage.js';
import { Picture, TILE_RADIUS } from './pages/tiles.js';
import { WidgetsPage } from './pages/widgetsPage.js';
import { LockPreview } from './preview.js';

export type Picked = Part | 'picture';

interface Page {
  readonly actor: Clutter.Actor;
  sync(look: LockLook): void;
}

export interface LockEditorHost {
  readonly parent: Clutter.Actor;
  readonly monitor: Monitor;
  stepAside(): () => void;
  showOptions(content: Clutter.Actor, anchor: () => Rect, sync: () => void, closed: () => void): void;
  closeOptions(): void;
  optionsChanged(): void;
}

const TILE_WIDTH = 104;
const BUTTON = { width: 76, height: 48, radius: 10, cover: true };

const transformedBox = (actor: Clutter.Actor): Rect => {
  const [x, y] = actor.get_transformed_position();
  const [width, height] = actor.get_transformed_size();
  return { x, y, width, height };
};

/**
 * The lock screen while customising: a live preview filling the screen, whose clock, widgets and sign-in are dragged
 * into place and picked to show their own options beside them, with its picture's options behind the picture in the corner.
 */
export class LockEditor {
  readonly layer = new St.Widget({ name: 'kestrel-lock-editor', style_class: 'kestrel-lock-editor', reactive: true, opacity: 0, layout_manager: new Clutter.FixedLayout() });
  readonly pictureButton = new St.Button({ name: 'kestrel-lock-picture-button', style_class: 'kestrel-customise-wallpaper', can_focus: true,
    accessible_name: t('lock-editor-picture'), y_align: Clutter.ActorAlign.CENTER });
  private readonly monitor: Monitor;
  private readonly draft = new LookSource({ ...settingsLook().look });
  private readonly preview: LockPreview;
  private readonly arranging: Arranging;
  private readonly bakery = new Bakery(this.layer);
  private readonly unwatch: () => void;
  private picked: Picked | null = null;
  private pictureShown = '';
  private cancelPicture = () => {};
  private closing = false;

  constructor(private readonly host: LockEditorHost) {
    this.monitor = host.monitor;
    this.layer.set_position(0, 0);
    this.layer.set_size(global.stage.width, global.stage.height);
    host.parent.add_child(this.layer);

    this.preview = new LockPreview(this.draft, this.monitor);
    this.layer.add_child(this.preview.actor);
    this.arranging = new Arranging(this.preview, this.draft, part => this.pick(part));
    this.pictureButton.connect('clicked', () => this.pick('picture'));

    this.unwatch = this.draft.watch(look => {
      this.showPicture(look);
      host.optionsChanged();
    });
    this.showPicture(this.draft.look);
    animateActor(this.layer, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
  }

  private get tile(): ThumbnailBounds {
    return { width: TILE_WIDTH, height: Math.round(TILE_WIDTH * this.monitor.height / this.monitor.width), radius: TILE_RADIUS, cover: true };
  }

  /** Whether a press on `actor` is meant for the lock screen's own parts rather than letting go of what's picked. */
  claims(actor: Clutter.Actor | null): boolean {
    if (!actor || actor === this.layer || actor === this.preview.actor) return false;
    return this.pictureButton.contains(actor) || this.preview.actor.contains(actor) && actor.reactive;
  }

  private pick(picked: Picked): void {
    if (this.picked === picked) {
      this.host.closeOptions();
      return;
    }
    const page = this.page(picked);
    this.picked = picked;
    this.arranging.select(picked === 'picture' ? null : picked);
    this.pictureButton.checked = picked === 'picture';
    page.sync(this.draft.look);
    this.host.showOptions(page.actor, () => transformedBox(picked === 'picture' ? this.pictureButton : this.arranging.frameOf(picked)),
      () => page.sync(this.draft.look), () => {
        if (this.picked !== picked) return;
        this.picked = null;
        this.arranging.select(null);
        this.pictureButton.checked = false;
      });
  }

  private page(picked: Picked): Page {
    switch (picked) {
    case 'clock': return new ClockPage(this.draft, this.preview.monument.clock);
    case 'signIn': return new GlassPage(this.draft, this.bakery, this.tile);
    case 'picture': return new PicturePage(this.draft, this.bakery, this.tile, folder => this.askPicture(folder));
    case 'widgets': return new WidgetsPage(this.draft);
    }
  }

  private showPicture(look: LockLook): void {
    const file = pictureFile(look);
    const shown = `${file?.get_uri() ?? ''} ${isDark()}`;
    if (shown === this.pictureShown) return;
    this.pictureShown = shown;
    this.cancelPicture();
    const picture = new Picture(BUTTON);
    this.pictureButton.set_child(picture.actor);
    this.cancelPicture = this.bakery.bake(materialFrost('clear', isDark() ? 'dark' : 'light'), file, BUTTON, thumbnail => picture.show(thumbnail));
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
    this.pictureButton.destroy();
    this.layer.destroy();
  }
}
