import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import { animateActor, Curve, Duration } from '../../../shared/motion/motion.js';
import { AlertView, type Answer } from './alertView.js';

const TOP_LEFT = 1;
const TOP_RIGHT = 2;
const BOTTOM_RIGHT = 4;
const BOTTOM_LEFT = 8;
const SHEET_WIDTH = 420;
const SIDE_MARGIN = 24;
const SAMPLE_DEPTH = 8;
const LIGHT_FROM = 140;

type Rgb = [number, number, number];

const luminance = ([red, green, blue]: Rgb) => 0.2126 * red + 0.7152 * green + 0.0722 * blue;

/**
 * An alert that slides out from under a window's titlebar, in the titlebar's colour. The rest of the
 * window is dimmed and takes no input until the alert is answered; the titlebar still moves the window.
 */
export class SheetAlert {
  private readonly actor: Meta.WindowActor;
  private readonly root = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
  private readonly titlebar = new St.Widget({ reactive: true });
  private readonly area = new St.Widget({ clip_to_allocation: true, layout_manager: new Clutter.FixedLayout() });
  private readonly dim = new St.Widget({ style_class: 'kestrel-alert-dim', reactive: true });
  private readonly titlebarHeight: number;
  private focusLater = 0;
  readonly view: AlertView;

  constructor(alert: Meta.Alert, private readonly window: Meta.Window, answer: (answer: Answer) => void) {
    this.actor = window.get_compositor_private() as Meta.WindowActor;
    this.view = new AlertView(alert, null, answer);
    this.view.add_style_class_name('kestrel-alert-sheet');

    this.area.add_child(this.dim);
    this.area.add_child(this.view);
    this.root.add_child(this.titlebar);
    this.root.add_child(this.area);
    this.actor.add_child(this.root);

    const ownTitlebar = alert.get_titlebar_height();
    const drawnByKestrel = ownTitlebar < 0 && window.get_titlebar_height() > 0;
    this.titlebarHeight = drawnByKestrel ? window.get_titlebar_height() : Math.max(ownTitlebar, 0);
    const sampled = drawnByKestrel ? null : this.sample();
    this.paint(sampled ?? this.kestrelTitlebar());
    if (!drawnByKestrel && !sampled) this.actor.connectObject('first-frame', () => this.repaint(), this.root);
    this.titlebar.connect('button-press-event', (_actor, event: Clutter.Event) => this.move(event));
    this.dim.connect('button-press-event', () => this.raise());
    window.connectObject('size-changed', () => this.layout(), this.root);
    global.display.connectObject('notify::focus-window', () => this.syncFocus(), this.root);
    St.ThemeContext.get_for_stage(global.stage).connectObject('notify::scale-factor', () => this.layout(), this.root);

    this.layout();
    this.open();
    this.syncFocus();
  }

  close(): void {
    this.window.disconnectObject(this.root);
    global.display.disconnectObject(this.root);
    if (this.focusLater) global.compositor.get_laters().remove(this.focusLater);
    this.releaseFocus();
    this.root.reactive = false;
    animateActor(this.dim, { opacity: 0, duration: Duration.quick, curve: Curve.gentle });
    animateActor(this.view, {
      translation_y: -this.view.height, duration: Duration.quick, curve: Curve.gentle,
      onStopped: () => this.root.destroy(),
    });
  }

  private paint(color: Rgb): void {
    const light = luminance(color) >= LIGHT_FROM;
    this.view.set_style(`background-color: rgb(${color.join(', ')});`);
    for (const [tone, shown] of [['light', light], ['dark', !light]] as const) {
      this.view[shown ? 'add_style_class_name' : 'remove_style_class_name'](`kestrel-alert-${tone}`);
      this.dim[shown ? 'add_style_class_name' : 'remove_style_class_name'](`kestrel-alert-dim-${tone}`);
    }
  }

  private repaint(): void {
    this.actor.disconnectObject(this.root);
    const sampled = this.sample();
    if (sampled) this.paint(sampled);
  }

  private sample(): Rgb | null {
    const frame = this.window.get_frame_rect();
    const buffer = this.window.get_buffer_rect();
    const x = frame.x - buffer.x + Math.floor(frame.width / 2);
    const y = frame.y - buffer.y + Math.max(Math.floor(this.titlebarHeight / 2), SAMPLE_DEPTH);
    const [read, color] = Shell.util_get_window_color(this.actor, x, y);
    return read ? [color.red, color.green, color.blue] : null;
  }

  private kestrelTitlebar(): Rgb {
    const probe = new St.Widget({ style_class: 'kestrel-titlebar', opacity: 0 });
    this.root.add_child(probe);
    const { red, green, blue } = probe.get_theme_node().get_background_color();
    probe.destroy();
    return [red, green, blue];
  }

  private layout(): void {
    const scale = St.ThemeContext.get_for_stage(global.stage).scaleFactor;
    const frame = this.window.get_frame_rect();
    const buffer = this.window.get_buffer_rect();
    const [corners, radius] = this.window.get_rounded_corners();
    const width = frame.width * scale;
    const top = Math.min(this.titlebarHeight, frame.height) * scale;
    const round = (corner: number, edge = true) => (edge && corners & corner ? radius * scale : 0);

    this.root.set({ x: frame.x - buffer.x, y: frame.y - buffer.y, scale_x: 1 / scale, scale_y: 1 / scale });
    this.titlebar.set({ x: 0, y: 0, width, height: top });
    this.area.set({ x: 0, y: top, width, height: frame.height * scale - top });
    this.dim.set({ x: 0, y: 0, width, height: this.area.height });
    const underEdge = top === 0;
    this.dim.set_style(`border-radius: ${round(TOP_LEFT, underEdge)}px ${round(TOP_RIGHT, underEdge)}px ${round(BOTTOM_RIGHT)}px ${round(BOTTOM_LEFT)}px;`);
    const sheetWidth = Math.min(SHEET_WIDTH * scale, width - 2 * SIDE_MARGIN * scale);
    this.view.set({ x: Math.round((width - sheetWidth) / 2), y: 0, width: sheetWidth });
  }

  private open(): void {
    const [, height] = this.view.get_preferred_height(this.view.width);
    this.view.translation_y = -height;
    this.dim.opacity = 0;
    animateActor(this.dim, { opacity: 255, duration: Duration.moderate, curve: Curve.gentle });
    animateActor(this.view, { translation_y: 0, duration: Duration.moderate, curve: Curve.settle });
  }

  private syncFocus(): void {
    const focused = global.display.focus_window;
    if (focused === this.window) this.focusAfterWindow();
    else if (focused) this.releaseFocus();
  }

  private focusAfterWindow(): void {
    this.focusLater ||= global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
      this.focusLater = 0;
      this.view.focus();
      return GLib.SOURCE_REMOVE;
    });
  }

  private releaseFocus(): void {
    const keyFocus = global.stage.key_focus;
    if (keyFocus && this.view.contains(keyFocus)) global.stage.set_key_focus(null);
  }

  private raise(): boolean {
    this.window.activate(global.get_current_time());
    this.view.focus();
    return Clutter.EVENT_STOP;
  }

  private move(event: Clutter.Event): boolean {
    if (event.get_button() !== Clutter.BUTTON_PRIMARY) return this.raise();
    this.raise();
    const sprite = global.stage.get_context().get_backend().get_sprite(global.stage, event);
    const [x, y] = event.get_coords();
    this.window.begin_grab_op(Meta.GrabOp.MOVING, sprite, event.get_time(), new Graphene.Point({ x, y }));
    return Clutter.EVENT_STOP;
  }
}
