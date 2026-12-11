import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import { LockEditor } from '../../auth/lockScreen/editor/editor.js';
import { Bakery } from '../../auth/lockScreen/editor/pages/bakery.js';
import { Segments } from '../../auth/lockScreen/editor/pages/tiles.js';
import { PHOTO_TYPES } from '../../auth/lockScreen/look/picture.js';
import * as Main from '../../core/main.js';
import { askFileChooser } from '../../shared/dbus/fileChooser.js';
import { openSettings } from '../../system/settingsPages.js';
import { openUri } from '../../shared/apps/launch.js';
import { t } from '../../shared/i18n/index.js';
import { animateActor, Curve, Duration, stillMotion } from '../../shared/motion/motion.js';
import type { DesktopIcons } from '../icons/desktopIcons.js';
import { watchTaskbarShapes } from '../panel/islands/shapes.js';
import type { PanelSet } from '../panel/panels.js';
import type { EditMode } from '../widgets/edit/editMode.js';
import type { WidgetEditing } from '../widgets/desktop/desktopWidgets.js';
import { scaleFactor } from '../widgets/core/sizes.js';
import { DESKTOP, settingsOf, Snapshot, watchLook } from './look/settings.js';
import { readApplied, restoreApplied } from './themes/store.js';
import { type BackgroundFactory, deskBox, Lift } from './lift/lift.js';
import { GlassChoices, type GlassHost } from './glass/glassChoices.js';
import { glassSheet } from './glass/glassSheet.js';
import { DesktopIconsEditable } from './objects/desktopIcons.js';
import { GustEditable } from './objects/gust.js';
import { TaskbarEditable } from './objects/taskbar/taskbar.js';
import { TextEditable } from './objects/text.js';
import { WallpaperEditable } from './objects/wallpaper/wallpaper.js';
import { WallpaperButton } from './objects/wallpaper/wallpaperButton.js';
import { CornerKnob } from './objects/window/cornerKnob.js';
import { CursorSample } from './objects/window/cursorSample.js';
import { LiveWindow } from './objects/window/liveWindow.js';
import { ColourChoices, type ColourSource } from './colour/colourChoices.js';
import { colourSheet } from './colour/colourSheet.js';
import { LockNotifications } from './lock/lockNotifications.js';
import { Floating, type FloatingKind } from './selection/floating.js';
import { Selection, type Options } from './selection/selection.js';
import { cursorLibrary } from './cursors/cursorLibrary.js';
import { fontLibrary } from './sheets/fontLibrary.js';
import { gustSheet } from './sheets/gustSheet.js';
import { taskbarSheet } from './sheets/taskbarSheet.js';
import type { Sheet } from './sheets/sheet.js';
import { wallpaperLibrary } from './sheets/wallpaperLibrary.js';
import { ThemeChoices } from './themes/themeChoices.js';
import { separator, Toolbar, tool, type Area } from './toolbar.js';
import { setWallpaper } from './wallpapers.js';

export type Edited = 'desktop' | 'lock';
export const OPENED = ['wallpaper', 'taskbar', 'colour', 'themes'] as const;
export type Opened = typeof OPENED[number];

export interface CustomiseHost {
  readonly uiGroup: Clutter.Actor;
  readonly panels: PanelSet;
  readonly desktopIcons: DesktopIcons;
  addChrome(actor: Clutter.Actor): void;
  editWidgets(editing: WidgetEditing): EditMode;
  createBackground: BackgroundFactory;
  readonly colours: ColourSource;
}

const HIDDEN_WINDOWS = [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG, Meta.WindowType.UTILITY];
const MARGIN = 20;
const GAP = 16;

const isPress = (type: Clutter.EventType) => type === Clutter.EventType.BUTTON_PRESS || type === Clutter.EventType.TOUCH_BEGIN;
const isMotion = (type: Clutter.EventType) => type === Clutter.EventType.MOTION || type === Clutter.EventType.TOUCH_UPDATE;
const isRelease = (type: Clutter.EventType) => type === Clutter.EventType.BUTTON_RELEASE || type === Clutter.EventType.TOUCH_END || type === Clutter.EventType.TOUCH_CANCEL;

/**
 * Customising the desktop and the lock screen in place: windows step aside, the app in front stays drawn live, and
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
  private readonly colourButton = tool(t('customise-colour'), () => this.toggleColour());
  private readonly themesButton = tool(t('customise-themes'), () => this.toggleThemes());
  private readonly notificationsButton = tool(t('customise-notifications'), () => this.toggleFloating('notifications', this.notificationsButton, () => new LockNotifications()));
  private readonly doneButton = tool(t('customise-done'), () => this.finish(), true);
  private readonly monitor = Main.layoutManager.primaryMonitor!;
  private readonly lift: Lift;
  private readonly window: LiveWindow;
  private readonly knob: CornerKnob;
  private readonly pointer: CursorSample;
  private readonly taskbar: TaskbarEditable;
  private readonly wallpaper: WallpaperEditable;
  private readonly wallpaperButton = new WallpaperButton(() => this.toggle(this.wallpaper));
  private readonly selection: Selection;
  private readonly snapshot = new Snapshot();
  private readonly appliedBefore = readApplied();
  private readonly faded = new Set<Meta.WindowActor>();
  private readonly editing: EditMode;
  private readonly unwatch: (() => void)[];
  private readonly floating = new Floating(this.controls);
  private readonly bakery = new Bakery(this.surfaces);
  private readonly glass: GlassHost = {
    choices: key => new GlassChoices(key, this.bakery),
    more: () => this.openSheet(glassSheet(this.bakery)),
  };
  private sheet: Sheet | null = null;
  private themeChoices: ThemeChoices | null = null;
  private lockEditor: LockEditor | null = null;
  private edited: Edited = 'desktop';
  private grab: Clutter.Grab | null;
  private closing = false;

  constructor(private readonly host: CustomiseHost, edited: Edited, private readonly closed: () => void) {
    this.lift = new Lift(host.uiGroup, this.monitor, host.createBackground);
    this.window = new LiveWindow(this.monitor, this.glass);
    this.knob = new CornerKnob(this.window);
    this.pointer = new CursorSample(this.window, () => this.openSheet(cursorLibrary(() => this.closeSheet(), {
      getMore: () => this.toSettings('appearance/cursors'),
      showFolder: () => this.showCursorFolder(),
    })));
    this.taskbar = new TaskbarEditable(host.panels, this.monitor, this.surfaces, this.layer, () => host.colours.accent(),
      () => this.openSheet(taskbarSheet(this.glass)));
    const desktop = settingsOf(DESKTOP);
    this.wallpaper = new WallpaperEditable(this.monitor, {
      button: this.wallpaperButton.actor,
      buttonArea: () => this.deskAreaOf(this.wallpaperButton.actor),
      choosePicture: () => void this.chooseWallpaper(),
      library: () => this.openSheet(wallpaperLibrary(() => this.closeSheet(), () => host.colours.wallpaperLook())),
      icons: {
        get on() {
          return desktop.get_boolean('icons');
        },
        toggle: () => desktop.set_boolean('icons', !desktop.get_boolean('icons')),
      },
    });
    const fonts = () => this.openSheet(fontLibrary(() => this.toSettings('appearance/fonts')));
    const carry = (x: number, y: number, source: Clutter.Actor | null) => this.taskbar.grab(x, y, source);
    this.selection = new Selection([
      new TextEditable(() => [host.panels.primary.elements.clockButton], fonts, carry),
      new GustEditable(() => host.panels.primary.gustButton.button, () => this.taskbar.selected, this.glass, () => this.openSheet(gustSheet()), carry),
      this.knob,
      this.pointer,
      this.window,
      this.taskbar,
      new DesktopIconsEditable(host.desktopIcons, sheet => this.openSheet(sheet)),
      this.wallpaper,
    ], { controls: this.controls, cursor: this.layer, toScreen: area => this.lift.toScreen(area), room: () => this.room(),
      beside: area => this.taskbar.beside(area) });
    this.switcher.actor.y_align = Clutter.ActorAlign.CENTER;
    this.layer.set_size(global.stage.width, global.stage.height);
    for (const actor of [this.surfaces, this.lift.backdrop, this.selection.rings.actor, this.lift.flat]) this.layer.add_child(actor);
    for (const actor of [this.window.actor, this.knob.actor, this.pointer.actor, this.taskbar.handle]) this.surfaces.add_child(actor);
    this.lift.flat.add_child(this.controls);
    this.controls.add_child(this.toolbar.actor);
    this.controls.add_child(this.wallpaperButton.actor);
    host.addChrome(this.layer);
    this.fadeWindows();
    for (const panel of host.panels.all) panel.autoHide.arrange(true);
    this.editing = host.editWidgets({ parent: this.surfaces, tools: this.controls, toDesk: (x, y) => this.lift.toDesk(x, y), pickerArea: () => this.room(),
      avoided: () => this.window.actor.visible ? [deskBox(this.window.actor)] : [],
      stepAside: () => this.stepAside(),
      glassMore: () => this.glass.more(),
      showOptions: (content, beside) => this.floating.open('widget', content, () => {
        const area = beside();
        return area && this.lift.toScreen(area);
      }, () => this.room()) });
    this.surfaces.set_child_at_index(this.window.actor, 0);
    const shield = Main.screenShield.connect('active-changed', () => this.cancel());
    const icons = desktop.connect('changed::icons', () => this.raise());
    this.unwatch = [
      () => desktop.disconnect(icons),
      watchLook(() => this.sync()),
      host.colours.watch(() => this.floating.sync()),
      watchTaskbarShapes(() => this.place()),
      () => Main.screenShield.disconnect(shield),
    ];
    this.layer.connect('captured-event', (_actor, event: Clutter.Event) => this.capture(event));
    this.layer.connect('key-press-event', (_actor, event: Clutter.Event) => this.key(event));
    this.toolbar.actor.connect('notify::size', () => this.place());
    this.grab = Main.pushModal(this.layer, { dismissShell: false });
    this.layer.grab_key_focus();
    this.show(edited);
    this.raise();
    this.toolbar.actor.opacity = 0;
    animateActor(this.toolbar.actor, { opacity: 255, duration: Duration.moderate, curve: Curve.decelerate });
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
    this.editing.closePicker();
    this.selection.select(null);
    this.floating.close();
    this.closeSheet();
    if (edited === 'lock' && !this.lockEditor)
      this.openLockEditor();
    const lock = this.lockEditor?.layer;
    if (lock) {
      lock.show();
      animateActor(lock, { opacity: edited === 'lock' ? 255 : 0, duration: Duration.quick, curve: Curve.decelerate, onStopped: () => (lock.visible = this.edited === 'lock') });
    }
    const onDesktop = edited === 'desktop' ? 255 : 0;
    this.wallpaperButton.actor.reactive = edited === 'desktop';
    if (this.lockEditor) {
      this.lockEditor.pictureButton.reactive = edited === 'lock';
      animateActor(this.lockEditor.pictureButton, { opacity: 255 - onDesktop, duration: Duration.quick, curve: Curve.decelerate });
    }
    for (const actor of [...this.host.panels.all.map(panel => panel.actor), this.window.actor, this.knob.actor, this.pointer.actor, this.taskbar.handle, this.selection.rings.actor, this.wallpaperButton.actor])
      animateActor(actor, { opacity: onDesktop, duration: Duration.quick, curve: Curve.decelerate });
    const middle = edited === 'lock' ? [this.notificationsButton, separator()] : [this.colourButton, this.themesButton, separator()];
    this.toolbar.show([this.cancelButton, this.switcher.actor, separator(), ...middle, this.doneButton]);
    this.place();
  }

  private openLockEditor(): void {
    this.lockEditor = new LockEditor({
      parent: this.surfaces,
      monitor: this.monitor,
      stepAside: () => this.stepAside(),
      showOptions: (content, anchor, sync, closed) => this.floating.open('lock', content, anchor, () => this.room(), sync, closed),
      closeOptions: () => this.floating.close(),
      optionsChanged: () => this.floating.sync(),
    });
    this.controls.add_child(this.lockEditor.pictureButton);
    this.lockEditor.pictureButton.opacity = 0;
    this.place();
  }

  private toggleColour(): void {
    this.toggleFloating('colour', this.colourButton, () => new ColourChoices(this.host.colours, () => this.openSheet(colourSheet())));
  }

  private toggleThemes(): void {
    this.toggleFloating('themes', this.themesButton, () => (this.themeChoices = new ThemeChoices((method, title, options) => this.askFile(method, title, options))));
  }

  private toggleFloating(kind: FloatingKind, button: St.Button, choices: () => Options): void {
    if (this.floating.kind === kind) {
      this.floating.close();
      return;
    }
    this.selection.select(null);
    const shown = choices();
    this.floating.open(kind, shown.actor, () => {
      const [x, y] = button.get_transformed_position();
      const [width, height] = button.get_transformed_size();
      return { x, y, width, height };
    }, () => this.room(), () => shown.sync());
  }

  private raise(): void {
    const [, toolbarWidth] = this.toolbar.actor.get_preferred_width(-1);
    const [, toolbarHeight] = this.toolbar.actor.get_preferred_height(toolbarWidth);
    const sharp = [...this.host.uiGroup.get_children().filter(actor => actor !== this.layer && actor.visible), this.surfaces];
    this.lift.raise(toolbarHeight + 2 * GAP * scaleFactor(), sharp);
    this.place();
  }

  private place(): void {
    const { x, y, width, height } = this.monitor;
    const [, toolbarWidth] = this.toolbar.actor.get_preferred_width(-1);
    const [, toolbarHeight] = this.toolbar.actor.get_preferred_height(toolbarWidth);
    const bottom = y + height - GAP * scaleFactor();
    this.toolbar.actor.set_position(Math.round(x + (width - toolbarWidth) / 2), Math.round(bottom - toolbarHeight));
    const [, buttonHeight] = this.wallpaperButton.actor.get_preferred_height(-1);
    const corner = [Math.round(x + MARGIN * scaleFactor()), Math.round(bottom - (toolbarHeight + buttonHeight) / 2)] as const;
    this.wallpaperButton.actor.set_position(...corner);
    this.lockEditor?.pictureButton.set_position(...corner);
    this.selection.place();
    this.sheet?.place(this.room());
    this.floating.place();
    this.editing.placePicker();
  }

  private room(): Area {
    const { x, y, width } = this.monitor;
    const margin = MARGIN * scaleFactor();
    const [, toolbarY] = this.toolbar.actor.get_position();
    return { x: x + margin, y: y + margin, width: width - 2 * margin, height: toolbarY - GAP * scaleFactor() - y - margin };
  }

  private deskAreaOf(actor: Clutter.Actor): Area {
    const [x, y] = actor.get_transformed_position();
    const [width, height] = actor.get_transformed_size();
    const [left, top] = this.lift.toDesk(x, y);
    const [right, bottom] = this.lift.toDesk(x + width, y + height);
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  private toggle(editable: WallpaperEditable): void {
    this.floating.close();
    this.selection.select(this.selection.selected === editable ? null : editable);
  }

  /** Shows the lock screen, or the options of the wallpaper, the taskbar, the colours or the themes, as if they were picked. */
  open(opened: Opened | 'lock'): void {
    if (opened === 'lock') {
      this.show('lock');
      return;
    }
    if (this.edited !== 'desktop') this.show('desktop');
    if (opened === 'wallpaper' || opened === 'taskbar') this.selection.select(opened === 'wallpaper' ? this.wallpaper : this.taskbar);
    else if (this.floating.kind === opened) return;
    else if (opened === 'colour') this.toggleColour();
    else this.toggleThemes();
  }

  importTheme(file: Gio.File): void {
    this.open('themes');
    void this.themeChoices!.importFile(file);
  }

  private openSheet(sheet: Sheet): void {
    this.closeSheet();
    this.selection.select(null);
    this.floating.close();
    this.sheet = sheet;
    this.controls.add_child(sheet.actor);
    sheet.place(this.room());
    sheet.open();
  }

  private closeSheet(): void {
    this.sheet?.close();
    this.sheet = null;
  }

  private sync(): void {
    this.wallpaperButton.sync();
    this.selection.sync();
    this.floating.sync();
    this.sheet?.sync();
    this.sheet?.place(this.room());
  }

  private onControls(source: Clutter.Actor | null): boolean {
    return !!source && source !== this.controls && this.controls.contains(source);
  }

  private capture(event: Clutter.Event): boolean {
    const type = event.type();
    const source = global.stage.get_event_actor(event);
    if (this.edited === 'lock') {
      if (isPress(type) && !this.floating.contains(source) && !this.lockEditor!.claims(source) && !(source && this.notificationsButton.contains(source))) this.floating.close();
      return Clutter.EVENT_PROPAGATE;
    }
    const [stageX, stageY] = event.get_coords();
    const [x, y] = this.lift.toDesk(stageX, stageY);
    if (type === Clutter.EventType.SCROLL)
      return !this.onControls(source) && this.selection.scroll(x, y, event) ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
    if (this.sheet) {
      if (!isPress(type) || (source && this.sheet.actor.contains(source))) return Clutter.EVENT_PROPAGATE;
      this.closeSheet();
      return Clutter.EVENT_STOP;
    }
    if (isPress(type) && !this.floating.contains(source) && ![this.colourButton, this.themesButton].some(button => source && button.contains(source))) this.floating.close();
    const elsewhere = this.onControls(source) || this.editing.claims(source, stageX, stageY);
    if (isPress(type)) {
      if (elsewhere) return Clutter.EVENT_PROPAGATE;
      this.editing.closePicker();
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

  private async askFile(method: 'OpenFile' | 'SaveFile', title: string, options: Record<string, GLib.Variant>): Promise<string | null> {
    const resume = this.stepAside();
    const [uri] = await askFileChooser(method, title, options);
    if (this.closing) return null;
    resume();
    return uri ?? null;
  }

  private async chooseWallpaper(): Promise<void> {
    const title = t('customise-wallpaper-file');
    const uri = await this.askFile('OpenFile', title, { filters: new GLib.Variant('a(sa(us))', [[title, PHOTO_TYPES.map((type): [number, string] => [1, type])]]) });
    if (uri) setWallpaper(Gio.File.new_for_uri(uri));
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

  private key(event: Clutter.Event): boolean {
    if (event.get_key_symbol() !== Clutter.KEY_Escape)
      return this.selection.selected === this.taskbar && !this.sheet ? this.taskbar.key(event) : Clutter.EVENT_PROPAGATE;
    if (this.editing.picking) this.editing.closePicker();
    else if (this.sheet) this.closeSheet();
    else if (this.floating.kind) this.floating.close();
    else if (this.selection.selected) this.selection.select(null);
    else this.cancel();
    return Clutter.EVENT_STOP;
  }

  private showCursorFolder(): void {
    const folder = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'icons']));
    GLib.mkdir_with_parents(folder.get_path()!, 0o755);
    this.window.keepStandIn();
    this.finish();
    openUri(folder.get_uri());
  }

  private toSettings(page: 'appearance/cursors' | 'appearance/fonts'): void {
    this.window.keepStandIn();
    this.finish();
    openSettings(page);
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
    this.floating.close();
    this.closeSheet();
    this.lockEditor?.close();
    this.bakery.destroy();
    this.window.close();
    for (const actor of this.faded) animateActor(actor, { opacity: 255, duration: stillMotion() ? 0 : Duration.quick, curve: Curve.gentle });
    for (const panel of this.host.panels.all) {
      panel.autoHide.arrange(false);
      animateActor(panel.actor, { opacity: 255, duration: Duration.quick, curve: Curve.decelerate });
    }
    for (const actor of [this.controls, this.window.actor, this.knob.actor, this.pointer.actor, this.taskbar.handle, this.selection.rings.actor]) animateActor(actor, { opacity: 0, duration: Duration.quick, curve: Curve.decelerate });
    const lowered = new Promise<void>(resolve => this.lift.lower(resolve));
    void Promise.all([this.editing.leave(), lowered]).then(() => this.layer.destroy());
  }
}
