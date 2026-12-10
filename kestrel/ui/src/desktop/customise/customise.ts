import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import { LockEditor } from '../../auth/lockScreen/editor/editor.js';
import { Segments } from '../../auth/lockScreen/editor/pages/tiles.js';
import { PHOTO_TYPES } from '../../auth/lockScreen/look/picture.js';
import * as Main from '../../core/main.js';
import { askFileChooser } from '../../shared/dbus/fileChooser.js';
import { t } from '../../shared/i18n/index.js';
import { animateActor, Curve, Duration, stillMotion } from '../../shared/motion/motion.js';
import { watchTaskbarShapes } from '../panel/islands/shapes.js';
import type { PanelSet } from '../panel/panels.js';
import type { EditMode } from '../widgets/edit/editMode.js';
import type { WidgetEditing } from '../widgets/desktop/desktopWidgets.js';
import { scaleFactor } from '../widgets/core/sizes.js';
import { Snapshot, watchLook } from './look/settings.js';
import { readApplied, restoreApplied } from './look/themes.js';
import { Hints } from './hints.js';
import { type BackgroundFactory, Lift } from './lift/lift.js';
import { LookTools } from './lookTools.js';
import { SaveTheme } from './saveTheme.js';
import { TaskbarGrip } from './taskbarGrip.js';
import { TaskbarOptions } from './taskbarOptions.js';
import { back, separator, Toolbar, tool, type Area } from './toolbar.js';
import { setWallpaper, WallpaperChoices } from './wallpapers.js';

export type Edited = 'desktop' | 'lock';
type Mode = 'home' | 'look' | 'save' | 'wallpaper' | 'taskbar';

export interface CustomiseHost {
  readonly uiGroup: Clutter.Actor;
  readonly panels: PanelSet;
  addChrome(actor: Clutter.Actor): void;
  editWidgets(editing: WidgetEditing): EditMode;
  arrangeTaskbar(then: () => void): void;
  createBackground: BackgroundFactory;
}

const HIDDEN_WINDOWS = [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG, Meta.WindowType.UTILITY];
const MARGIN = 20;
const GAP = 16;

const isPress = (type: Clutter.EventType) => type === Clutter.EventType.BUTTON_PRESS || type === Clutter.EventType.TOUCH_BEGIN;
const isMotion = (type: Clutter.EventType) => type === Clutter.EventType.MOTION || type === Clutter.EventType.TOUCH_UPDATE;
const isRelease = (type: Clutter.EventType) => type === Clutter.EventType.BUTTON_RELEASE || type === Clutter.EventType.TOUCH_END || type === Clutter.EventType.TOUCH_CANCEL;

/**
 * Customising the desktop and the lock screen in place: windows step aside, everything there is clicked to change, and
 * one floating toolbar shows the tools for what was picked.
 */
export class Customise {
  private readonly layer = new St.Widget({ name: 'kestrel-customise', reactive: true, can_focus: true, layout_manager: new Clutter.FixedLayout() });
  private readonly surfaces = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  private readonly controls = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  private readonly toolbar = new Toolbar();
  private readonly switcher = new Segments<Edited>([{ value: 'desktop', label: t('customise-desktop') }, { value: 'lock', label: t('customise-lock-screen') }],
    edited => this.show(edited));
  private readonly cancelButton = tool(t('customise-cancel'), () => this.cancel());
  private readonly doneButton = tool(t('customise-done'), () => this.finish(), true);
  private readonly look = new LookTools(() => this.mode('save'));
  private readonly monitor = Main.layoutManager.primaryMonitor!;
  private readonly lift: Lift;
  private frame: Area;
  private readonly grip: TaskbarGrip;
  private readonly hints: Hints;
  private readonly snapshot = new Snapshot();
  private readonly appliedBefore = readApplied();
  private readonly faded = new Set<Meta.WindowActor>();
  private readonly editing: EditMode;
  private readonly unwatch: (() => void)[];
  private lockEditor: LockEditor | null = null;
  private taskbarOptions: TaskbarOptions | null = null;
  private wallpapers: WallpaperChoices | null = null;
  private naming: SaveTheme | null = null;
  private edited: Edited = 'desktop';
  private shown: Mode = 'home';
  private grab: Clutter.Grab | null;
  private closing = false;

  constructor(private readonly host: CustomiseHost, edited: Edited, private readonly closed: () => void) {
    this.grip = new TaskbarGrip(host.panels, this.monitor);
    this.hints = new Hints(host.panels);
    this.lift = new Lift(host.uiGroup, this.monitor, host.createBackground);
    this.frame = this.monitor;
    this.switcher.actor.y_align = Clutter.ActorAlign.CENTER;
    this.layer.set_size(global.stage.width, global.stage.height);
    this.layer.add_child(this.surfaces);
    this.layer.add_child(this.lift.flat);
    this.surfaces.add_child(this.grip.handle);
    this.lift.flat.add_child(this.controls);
    this.controls.add_child(this.toolbar.actor);
    host.addChrome(this.layer);
    host.uiGroup.add_child(this.hints.actor);
    this.fadeWindows();
    for (const panel of host.panels.all) panel.autoHide.arrange(true);
    this.editing = host.editWidgets({ parent: this.surfaces, tools: this.controls, toDesk: (x, y) => this.lift.toDesk(x, y), pickerArea: () => this.pickerArea(),
      stepAside: () => this.stepAside() });
    const shield = Main.screenShield.connect('active-changed', () => this.cancel());
    this.unwatch = [
      watchLook(() => this.sync()),
      watchTaskbarShapes(() => this.place()),
      () => Main.screenShield.disconnect(shield),
    ];
    this.layer.connect('captured-event', (_actor, event: Clutter.Event) => this.capture(event));
    this.layer.connect('event', (_actor, event: Clutter.Event) => this.pressed(event));
    this.layer.connect('key-press-event', (_actor, event: Clutter.Event) => this.key(event.get_key_symbol()));
    this.toolbar.actor.connect('notify::size', () => this.place());
    this.grab = Main.pushModal(this.layer, { dismissShell: false });
    this.layer.grab_key_focus();
    this.show(edited);
    this.raise();
    this.hints.greet();
    this.toolbar.actor.opacity = 0;
    animateActor(this.toolbar.actor, { opacity: 255, duration: Duration.moderate, curve: Curve.decelerate });
  }

  private stackAboveTaskbar(): void {
    const { uiGroup, panels } = this.host;
    const children = uiGroup.get_children();
    const panelActors = panels.all.map(panel => panel.actor);
    const highest = panelActors.reduce((high, actor) => children.indexOf(actor) > children.indexOf(high) ? actor : high);
    uiGroup.set_child_above_sibling(this.hints.actor, highest);
    uiGroup.set_child_above_sibling(this.layer, this.hints.actor);
  }

  private fadeWindows(): void {
    const workspace = global.workspace_manager.get_active_workspace();
    for (const actor of global.get_window_actors()) {
      const window = actor.meta_window;
      if (!window || !HIDDEN_WINDOWS.includes(window.window_type) || !window.located_on_workspace(workspace) || window.minimized) continue;
      this.faded.add(actor);
      actor.connectObject('destroy', () => this.faded.delete(actor), this.layer);
      animateActor(actor, { opacity: 0, duration: stillMotion() ? 0 : Duration.quick, curve: Curve.gentle });
    }
  }

  private show(edited: Edited): void {
    this.edited = edited;
    this.switcher.sync(edited);
    this.stackAboveTaskbar();
    this.editing.closePicker();
    if (edited === 'lock' && !this.lockEditor)
      this.lockEditor = new LockEditor({ parent: this.surfaces, monitor: this.monitor, stepAside: () => this.stepAside(), pageChanged: () => this.showPage() });
    const lock = this.lockEditor?.layer;
    if (lock) {
      lock.show();
      animateActor(lock, { opacity: edited === 'lock' ? 255 : 0, duration: Duration.quick, curve: Curve.decelerate, onStopped: () => (lock.visible = this.edited === 'lock') });
    }
    for (const panel of this.host.panels.all) animateActor(panel.actor, { opacity: edited === 'lock' ? 0 : 255, duration: Duration.quick, curve: Curve.decelerate });
    this.mode('home');
  }

  private tools(mode: Mode): Clutter.Actor[] {
    const home = () => this.mode('home');
    switch (mode) {
    case 'home': {
      const middle = this.edited === 'lock' ? [this.lockEditor!.drawer.tabsActor]
        : [tool(t('customise-look'), () => this.mode('look'))];
      return [this.cancelButton, this.switcher.actor, separator(), ...middle, separator(), this.doneButton];
    }
    case 'look': return [back(home), ...this.look.tools];
    case 'save': return [back(() => this.mode('look')), this.naming!.actor];
    case 'wallpaper': return [back(home), ...this.wallpapers!.tools];
    case 'taskbar': return [back(home), ...this.taskbarOptions!.tools];
    }
  }

  private mode(mode: Mode): void {
    this.shown = mode;
    this.lockEditor?.drawer.close();
    this.taskbarOptions = mode === 'taskbar' ? new TaskbarOptions(() => this.arrange()) : null;
    this.wallpapers = mode === 'wallpaper' ? new WallpaperChoices(() => void this.chooseWallpaper()) : null;
    this.naming = mode === 'save' ? new SaveTheme(() => {
      this.look.refreshThemes();
      this.mode('look');
    }) : null;
    this.grip.show(this.edited === 'desktop' && (mode === 'home' || mode === 'taskbar'));
    this.hints.actor.visible = this.edited === 'desktop';
    this.hints.select(mode === 'taskbar');
    this.toolbar.show(this.tools(mode));
    this.toolbar.showAbove(this.wallpapers?.strip ?? null);
    this.naming?.focus();
    this.place();
  }

  private showPage(): void {
    const { drawer } = this.lockEditor!;
    this.toolbar.showAbove(drawer.showing ? drawer.page : null);
  }

  private raise(): void {
    const [, toolbarWidth] = this.toolbar.actor.get_preferred_width(-1);
    const [, toolbarHeight] = this.toolbar.actor.get_preferred_height(toolbarWidth);
    const sharp = [...this.host.uiGroup.get_children().filter(actor => actor !== this.layer && actor.visible), this.surfaces];
    this.frame = this.lift.raise(toolbarHeight + 2 * GAP * scaleFactor(), sharp);
    this.place();
  }

  private place(): void {
    const { x, y, width, height } = this.monitor;
    const [, toolbarWidth] = this.toolbar.actor.get_preferred_width(-1);
    const [, toolbarHeight] = this.toolbar.actor.get_preferred_height(toolbarWidth);
    const bottom = y + height - GAP * scaleFactor();
    this.toolbar.actor.set_position(Math.round(x + (width - toolbarWidth) / 2), Math.round(bottom - toolbarHeight));
    this.grip.place();
    this.hints.place();
    this.editing.placePicker();
  }

  private pickerArea(): Area {
    const { x, y, width } = this.frame;
    const margin = MARGIN * scaleFactor();
    const [, toolbarY] = this.toolbar.actor.get_position();
    return { x: x + margin, y: y + margin, width: width - 2 * margin, height: toolbarY - GAP * scaleFactor() - y - margin };
  }

  private sync(): void {
    this.look.sync();
    this.taskbarOptions?.sync();
    this.wallpapers?.sync();
  }

  private onTools(source: Clutter.Actor | null): boolean {
    return !!source && source !== this.controls && source !== this.grip.handle && this.controls.contains(source);
  }

  private capture(event: Clutter.Event): boolean {
    const type = event.type();
    if (this.edited !== 'desktop') return Clutter.EVENT_PROPAGATE;
    const [x, y] = this.lift.toDesk(...event.get_coords());
    if (isPress(type)) {
      const source = global.stage.get_event_actor(event);
      const onHandle = source === this.grip.handle;
      if (!onHandle && (this.onTools(source) || !this.grip.contains(x, y))) return Clutter.EVENT_PROPAGATE;
      this.editing.closePicker();
      this.grip.begin(x, y, onHandle);
      return Clutter.EVENT_STOP;
    }
    if (!this.grip.pressing) {
      if (isMotion(type)) this.hover(global.stage.get_event_actor(event), x, y);
      return Clutter.EVENT_PROPAGATE;
    }
    if (isMotion(type)) this.grip.follow(x, y);
    else if (isRelease(type)) {
      if (!this.grip.end(x, y)) this.mode('taskbar');
      this.place();
    }
    this.layer.set_cursor_type(this.grip.pressing && !this.grip.resizing ? Clutter.CursorType.GRABBING : Clutter.CursorType.INHERIT);
    return Clutter.EVENT_STOP;
  }

  private hover(source: Clutter.Actor | null, x: number, y: number): void {
    const overTaskbar = !this.onTools(source) && this.grip.contains(x, y);
    const overWallpaper = !overTaskbar && this.shown === 'home' && !this.editing.picking && !this.editing.dragging && !this.onTools(source) && !(source && this.editing.contains(source));
    this.hints.hover(overTaskbar ? 'taskbar' : overWallpaper ? 'wallpaper' : null, x, y);
    this.layer.set_cursor_type(overTaskbar ? Clutter.CursorType.GRAB : overWallpaper ? Clutter.CursorType.POINTER : Clutter.CursorType.INHERIT);
  }

  private pressed(event: Clutter.Event): boolean {
    if (!isPress(event.type()) || this.edited !== 'desktop') return Clutter.EVENT_PROPAGATE;
    const source = global.stage.get_event_actor(event);
    if (this.onTools(source) || (source && this.editing.contains(source))) return Clutter.EVENT_PROPAGATE;
    const picking = this.editing.picking;
    this.editing.closePicker();
    this.mode(picking || this.shown !== 'home' ? 'home' : 'wallpaper');
    return Clutter.EVENT_STOP;
  }

  openWallpapers(): void {
    this.mode('wallpaper');
  }

  private async chooseWallpaper(): Promise<void> {
    const resume = this.stepAside();
    const title = t('customise-wallpaper-file');
    const [uri] = await askFileChooser('OpenFile', title, { filters: new GLib.Variant('a(sa(us))', [[title, PHOTO_TYPES.map((type): [number, string] => [1, type])]]) });
    if (this.closing) return;
    resume();
    if (uri) setWallpaper(Gio.File.new_for_uri(uri));
  }

  private arrange(): void {
    this.host.arrangeTaskbar(this.stepAside());
  }

  private stepAside(): () => void {
    if (this.grab) Main.popModal(this.grab);
    this.grab = null;
    this.layer.hide();
    this.hints.actor.hide();
    this.lift.lower(() => {});
    return () => {
      if (this.closing) return;
      this.layer.show();
      this.raise();
      this.hints.actor.visible = this.edited === 'desktop';
      this.grab = Main.pushModal(this.layer, { dismissShell: false });
      this.layer.grab_key_focus();
      this.place();
    };
  }

  private key(symbol: number): boolean {
    if (symbol !== Clutter.KEY_Escape) return Clutter.EVENT_PROPAGATE;
    if (this.editing.picking) this.editing.closePicker();
    else if (this.shown === 'save') this.mode('look');
    else if (this.shown !== 'home') this.mode('home');
    else this.cancel();
    return Clutter.EVENT_STOP;
  }

  finish(): void {
    if (this.closing) return;
    this.lockEditor?.finish();
    this.close();
  }

  cancel(): void {
    if (this.closing) return;
    this.snapshot.restore();
    restoreApplied(this.appliedBefore);
    this.close();
  }

  private close(): void {
    this.closing = true;
    this.hints.actor.destroy();
    for (const stop of this.unwatch) stop();
    if (this.grab) Main.popModal(this.grab);
    this.grab = null;
    this.closed();
    this.layer.show();
    this.lockEditor?.close();
    for (const actor of this.faded) animateActor(actor, { opacity: 255, duration: stillMotion() ? 0 : Duration.quick, curve: Curve.gentle });
    for (const panel of this.host.panels.all) {
      panel.autoHide.arrange(false);
      animateActor(panel.actor, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
    }
    animateActor(this.controls, { opacity: 0, duration: Duration.quick, curve: Curve.decelerate });
    const lowered = new Promise<void>(resolve => this.lift.lower(resolve));
    void Promise.all([this.editing.leave(), lowered]).then(() => this.layer.destroy());
  }
}
