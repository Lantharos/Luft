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
import type { DesktopIcons } from '../icons/desktopIcons.js';
import { watchTaskbarShapes } from '../panel/islands/shapes.js';
import type { PanelSet } from '../panel/panels.js';
import type { EditMode } from '../widgets/edit/editMode.js';
import type { WidgetEditing } from '../widgets/desktop/desktopWidgets.js';
import { scaleFactor } from '../widgets/core/sizes.js';
import { DESKTOP, settingsOf, Snapshot, watchLook } from './look/settings.js';
import { readApplied, restoreApplied } from './look/themes.js';
import { type BackgroundFactory, Lift } from './lift/lift.js';
import { DesktopIconsEditable } from './objects/desktopIcons.js';
import { SampleWindow } from './objects/sampleWindow.js';
import { TaskbarEditable } from './objects/taskbar.js';
import { TextEditable } from './objects/text.js';
import { WallpaperEditable } from './objects/wallpaper.js';
import { Popover } from './selection/popover.js';
import { Selection } from './selection/selection.js';
import { ThemeChoices } from './themes.js';
import { separator, Toolbar, tool, type Area } from './toolbar.js';
import { setWallpaper } from './wallpapers.js';

export type Edited = 'desktop' | 'lock';

export interface CustomiseHost {
  readonly uiGroup: Clutter.Actor;
  readonly panels: PanelSet;
  readonly desktopIcons: DesktopIcons;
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
 * Customising the desktop and the lock screen in place: windows step aside, a sample window stands in for them, and
 * whatever is picked shows its own few options beside it, while most things change by being dragged.
 */
export class Customise {
  private readonly layer = new St.Widget({ name: 'kestrel-customise', reactive: true, can_focus: true, layout_manager: new Clutter.FixedLayout() });
  private readonly surfaces = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  private readonly controls = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  private readonly toolbar = new Toolbar();
  private readonly switcher = new Segments<Edited>([{ value: 'desktop', label: t('customise-desktop') }, { value: 'lock', label: t('customise-lock-screen') }],
    edited => this.show(edited));
  private readonly cancelButton = tool(t('customise-cancel'), () => this.cancel());
  private readonly themesButton = tool(t('customise-themes'), () => this.toggleThemes());
  private readonly doneButton = tool(t('customise-done'), () => this.finish(), true);
  private readonly monitor = Main.layoutManager.primaryMonitor!;
  private readonly lift: Lift;
  private frame: Area;
  private readonly window: SampleWindow;
  private readonly taskbar: TaskbarEditable;
  private readonly selection: Selection;
  private readonly snapshot = new Snapshot();
  private readonly appliedBefore = readApplied();
  private readonly faded = new Set<Meta.WindowActor>();
  private readonly editing: EditMode;
  private readonly unwatch: (() => void)[];
  private themes: { popover: Popover; choices: ThemeChoices } | null = null;
  private lockEditor: LockEditor | null = null;
  private edited: Edited = 'desktop';
  private grab: Clutter.Grab | null;
  private closing = false;

  constructor(private readonly host: CustomiseHost, edited: Edited, private readonly closed: () => void) {
    this.lift = new Lift(host.uiGroup, this.monitor, host.createBackground);
    this.frame = this.monitor;
    this.window = new SampleWindow(this.monitor);
    this.taskbar = new TaskbarEditable(host.panels, this.monitor, () => this.arrange());
    const desktop = settingsOf(DESKTOP);
    this.selection = new Selection([
      new TextEditable(() => [host.panels.primary.elements.clockButton, this.window.title]),
      this.window,
      this.taskbar,
      new DesktopIconsEditable(host.desktopIcons),
      new WallpaperEditable(this.monitor, () => void this.chooseWallpaper(), {
        get on() {
          return desktop.get_boolean('icons');
        },
        toggle: () => desktop.set_boolean('icons', !desktop.get_boolean('icons')),
      }),
    ], { controls: this.controls, cursor: this.layer, toScreen: area => this.lift.toScreen(area), room: () => this.room() });
    this.switcher.actor.y_align = Clutter.ActorAlign.CENTER;
    this.layer.set_size(global.stage.width, global.stage.height);
    this.layer.add_child(this.surfaces);
    this.layer.add_child(this.lift.flat);
    for (const actor of [...this.window.parts, this.taskbar.handle, this.selection.rings.actor]) this.surfaces.add_child(actor);
    this.lift.flat.add_child(this.controls);
    this.controls.add_child(this.toolbar.actor);
    host.addChrome(this.layer);
    this.fadeWindows();
    for (const panel of host.panels.all) panel.autoHide.arrange(true);
    this.editing = host.editWidgets({ parent: this.surfaces, tools: this.controls, toDesk: (x, y) => this.lift.toDesk(x, y), pickerArea: () => this.room(),
      stepAside: () => this.stepAside() });
    this.surfaces.set_child_at_index(this.window.actor, 0);
    const shield = Main.screenShield.connect('active-changed', () => this.cancel());
    const icons = desktop.connect('changed::icons', () => this.raise());
    this.unwatch = [
      () => desktop.disconnect(icons),
      watchLook(() => this.sync()),
      watchTaskbarShapes(() => this.place()),
      () => Main.screenShield.disconnect(shield),
    ];
    this.layer.connect('captured-event', (_actor, event: Clutter.Event) => this.capture(event));
    this.layer.connect('key-press-event', (_actor, event: Clutter.Event) => this.key(event.get_key_symbol()));
    this.toolbar.actor.connect('notify::size', () => this.place());
    this.grab = Main.pushModal(this.layer, { dismissShell: false });
    this.layer.grab_key_focus();
    this.show(edited);
    this.raise();
    this.toolbar.actor.opacity = 0;
    animateActor(this.toolbar.actor, { opacity: 255, duration: Duration.moderate, curve: Curve.decelerate });
  }

  private stackAboveTaskbar(): void {
    const { uiGroup, panels } = this.host;
    const children = uiGroup.get_children();
    const highest = panels.all.map(panel => panel.actor).reduce((high, actor) => children.indexOf(actor) > children.indexOf(high) ? actor : high);
    uiGroup.set_child_above_sibling(this.layer, highest);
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
    this.selection.select(null);
    this.closeThemes();
    if (edited === 'lock' && !this.lockEditor)
      this.lockEditor = new LockEditor({ parent: this.surfaces, monitor: this.monitor, stepAside: () => this.stepAside(), pageChanged: () => this.showPage() });
    const lock = this.lockEditor?.layer;
    if (lock) {
      lock.show();
      animateActor(lock, { opacity: edited === 'lock' ? 255 : 0, duration: Duration.quick, curve: Curve.decelerate, onStopped: () => (lock.visible = this.edited === 'lock') });
    }
    const onDesktop = edited === 'desktop' ? 255 : 0;
    for (const actor of [...this.host.panels.all.map(panel => panel.actor), this.window.actor, this.selection.rings.actor])
      animateActor(actor, { opacity: onDesktop, duration: Duration.quick, curve: Curve.decelerate });
    this.lockEditor?.drawer.close();
    const middle = edited === 'lock' ? this.lockEditor!.drawer.tabsActor : this.themesButton;
    this.toolbar.show([this.cancelButton, this.switcher.actor, separator(), middle, separator(), this.doneButton]);
    this.toolbar.showAbove(null);
    this.place();
  }

  private showPage(): void {
    const { drawer } = this.lockEditor!;
    this.toolbar.showAbove(drawer.showing ? drawer.page : null);
  }

  private toggleThemes(): void {
    if (this.themes) {
      this.closeThemes();
      return;
    }
    this.selection.select(null);
    const choices = new ThemeChoices();
    const popover = new Popover(choices.actor);
    this.controls.add_child(popover.actor);
    this.themes = { popover, choices };
    this.placeThemes();
    popover.open();
  }

  private closeThemes(): void {
    this.themes?.popover.close();
    this.themes = null;
  }

  private placeThemes(): void {
    if (!this.themes) return;
    const [x, y] = this.themesButton.get_transformed_position();
    const [width, height] = this.themesButton.get_transformed_size();
    const { x: left, width: wide } = this.monitor;
    this.themes.popover.place({ x, y, width, height }, { x: left + MARGIN, y: this.monitor.y, width: wide - 2 * MARGIN, height: y - this.monitor.y });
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
    this.selection.place();
    this.placeThemes();
    this.editing.placePicker();
  }

  private room(): Area {
    const { x, y, width } = this.frame;
    const margin = MARGIN * scaleFactor();
    const [, toolbarY] = this.toolbar.actor.get_position();
    return { x: x + margin, y: y + margin, width: width - 2 * margin, height: toolbarY - GAP * scaleFactor() - y - margin };
  }

  private sync(): void {
    this.selection.sync();
    this.themes?.choices.sync();
  }

  private onControls(source: Clutter.Actor | null): boolean {
    return !!source && source !== this.controls && this.controls.contains(source);
  }

  private capture(event: Clutter.Event): boolean {
    if (this.edited !== 'desktop') return Clutter.EVENT_PROPAGATE;
    const type = event.type();
    const source = global.stage.get_event_actor(event);
    const [stageX, stageY] = event.get_coords();
    const [x, y] = this.lift.toDesk(stageX, stageY);
    if (type === Clutter.EventType.SCROLL)
      return !this.onControls(source) && this.selection.scroll(x, y, event) ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
    const elsewhere = this.onControls(source) || this.editing.claims(source, stageX, stageY);
    if (isPress(type)) {
      if (elsewhere) return Clutter.EVENT_PROPAGATE;
      this.editing.closePicker();
      this.closeThemes();
      this.selection.pressAt(x, y, source);
      return Clutter.EVENT_STOP;
    }
    if (isMotion(type)) {
      if (this.selection.pressing) {
        this.selection.motion(x, y, source);
        return Clutter.EVENT_STOP;
      }
      if (elsewhere || this.editing.dragging) this.selection.leave();
      else this.selection.motion(x, y, source);
      return Clutter.EVENT_PROPAGATE;
    }
    if (isRelease(type) && this.selection.pressing) {
      this.selection.release(x, y);
      return Clutter.EVENT_STOP;
    }
    return Clutter.EVENT_PROPAGATE;
  }

  openWallpapers(): void {
    const { x, y, width, height } = this.monitor;
    this.selection.pressAt(x + width / 2, y + height / 3, null);
    this.selection.release(x + width / 2, y + height / 3);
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
    this.lift.lower(() => {});
    return () => {
      if (this.closing) return;
      this.layer.show();
      this.raise();
      this.grab = Main.pushModal(this.layer, { dismissShell: false });
      this.layer.grab_key_focus();
      this.place();
    };
  }

  private key(symbol: number): boolean {
    if (symbol !== Clutter.KEY_Escape) return Clutter.EVENT_PROPAGATE;
    if (this.editing.picking) this.editing.closePicker();
    else if (this.themes) this.closeThemes();
    else if (this.selection.selected) this.selection.select(null);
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
    for (const stop of this.unwatch) stop();
    if (this.grab) Main.popModal(this.grab);
    this.grab = null;
    this.closed();
    this.layer.show();
    this.selection.destroy();
    this.closeThemes();
    this.lockEditor?.close();
    for (const actor of this.faded) animateActor(actor, { opacity: 255, duration: stillMotion() ? 0 : Duration.quick, curve: Curve.gentle });
    for (const panel of this.host.panels.all) {
      panel.autoHide.arrange(false);
      animateActor(panel.actor, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
    }
    for (const actor of [this.controls, ...this.window.parts, this.taskbar.handle, this.selection.rings.actor]) animateActor(actor, { opacity: 0, duration: Duration.quick, curve: Curve.decelerate });
    const lowered = new Promise<void>(resolve => this.lift.lower(resolve));
    void Promise.all([this.editing.leave(), lowered]).then(() => this.layer.destroy());
  }
}
