import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { mainEdge, moveBar, type Edge } from '../../../../../packages/web/ui/src/taskbar/arrangement/index';
import type { Monitor } from '../../core/stage/layout.js';
import { glide } from '../../shared/motion/motion.js';
import type { PanelSet } from '../panel/panels.js';
import { taskbarArrangement } from '../panel/preferences/arrangement.js';
import { scaleFactor } from '../widgets/core/sizes.js';
import { KESTREL, settingsOf } from './look/settings.js';
import type { Area } from './toolbar.js';

interface Press {
  x: number;
  y: number;
  resizing: boolean;
  size: number;
  started: boolean;
}

const SIZES = { min: 40, max: 56 };
const PILL = { long: 44, short: 6 };
const REACH = 8;

const inward: Record<Edge, [number, number]> = { bottom: [0, -1], top: [0, 1], left: [1, 0], right: [-1, 0] };

/** Moving the taskbar to another edge by dragging it, and making it thicker or thinner by its handle. */
export class TaskbarGrip {
  readonly handle = new St.Widget({ name: 'kestrel-customise-handle', reactive: true, visible: false, layout_manager: new Clutter.BinLayout() });
  private readonly pill = new St.Widget({ style_class: 'kestrel-customise-handle', x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
  private readonly settings = settingsOf(KESTREL);
  private press: Press | null = null;

  constructor(private readonly panels: PanelSet, private readonly monitor: Monitor) {
    this.handle.add_child(this.pill);
    panels.primary.actor.connectObject('notify::allocation', () => this.place(), this.handle);
  }

  get pressing(): boolean {
    return !!this.press;
  }

  get resizing(): boolean {
    return !!this.press?.resizing;
  }

  private get edge(): Edge {
    return mainEdge(taskbarArrangement.current);
  }

  bounds(): Area | null {
    const boxes = this.panels.primary.islandSet.islands.filter(island => island.actor.mapped).map(island => {
      const [x, y] = island.actor.get_transformed_position();
      const [width, height] = island.actor.get_transformed_size();
      return { x, y, width, height };
    });
    if (!boxes.length) return null;
    const x = Math.min(...boxes.map(box => box.x));
    const y = Math.min(...boxes.map(box => box.y));
    return { x, y, width: Math.max(...boxes.map(box => box.x + box.width)) - x, height: Math.max(...boxes.map(box => box.y + box.height)) - y };
  }

  contains(x: number, y: number): boolean {
    const box = this.bounds();
    return !!box && x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;
  }

  /** How far the handle reaches up from a taskbar on the bottom edge, for whatever floats above it. */
  get reach(): number {
    return this.handle.visible && this.edge === 'bottom' ? this.handle.height : 0;
  }

  show(shown: boolean): void {
    this.handle.visible = shown;
    this.place();
  }

  place(): void {
    if (!this.handle.visible) return;
    const [boxX, boxY] = this.panels.primary.actor.get_transformed_position();
    const [boxWidth, boxHeight] = this.panels.primary.actor.get_transformed_size();
    const box = { x: boxX, y: boxY, width: boxWidth, height: boxHeight };
    const vertical = this.edge === 'left' || this.edge === 'right';
    const scale = scaleFactor();
    const [pillLong, pillShort] = [PILL.long * scale, PILL.short * scale];
    const [long, short] = [pillLong + 2 * REACH * scale, pillShort + 2 * REACH * scale];
    this.pill.set_size(vertical ? pillShort : pillLong, vertical ? pillLong : pillShort);
    this.handle.set_size(vertical ? short : long, vertical ? long : short);
    this.handle.set_cursor_type(vertical ? Clutter.CursorType.EW_RESIZE : Clutter.CursorType.NS_RESIZE);
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const position: Record<Edge, [number, number]> = {
      bottom: [middle.x - long / 2, box.y - short],
      top: [middle.x - long / 2, box.y + box.height],
      left: [box.x + box.width, middle.y - long / 2],
      right: [box.x - short, middle.y - long / 2],
    };
    const [x, y] = position[this.edge];
    this.handle.set_position(Math.round(x), Math.round(y));
  }

  begin(x: number, y: number, onHandle: boolean): void {
    this.press = { x, y, resizing: onHandle, size: this.settings.get_int('taskbar-size'), started: false };
  }

  follow(x: number, y: number): void {
    const press = this.press;
    if (!press) return;
    const [dx, dy] = [x - press.x, y - press.y];
    if (!press.started && Math.hypot(dx, dy) < St.Settings.get().drag_threshold * scaleFactor()) return;
    press.started = true;
    if (press.resizing) {
      const [ix, iy] = inward[this.edge];
      const size = Math.round(press.size + (dx * ix + dy * iy) / scaleFactor());
      const clamped = Math.max(SIZES.min, Math.min(SIZES.max, size));
      if (clamped !== this.settings.get_int('taskbar-size')) this.settings.set_int('taskbar-size', clamped);
      return;
    }
    this.handle.opacity = 0;
    this.panels.primary.actor.set_translation(dx, dy, 0);
  }

  /** Finishes the press, telling whether it was a drag rather than a click. */
  end(x: number, y: number): boolean {
    const press = this.press;
    this.press = null;
    if (!press?.started) return false;
    if (press.resizing) return true;
    this.handle.opacity = 255;
    const panel = this.panels.primary.actor;
    const edge = this.nearestEdge(x, y);
    if (edge === this.edge) glide(panel, { translation_x: 0, translation_y: 0 });
    else {
      panel.set_translation(0, 0, 0);
      taskbarArrangement.save(moveBar(taskbarArrangement.current, edge));
    }
    return true;
  }

  private nearestEdge(x: number, y: number): Edge {
    const { x: left, y: top, width, height } = this.monitor;
    const distances: [Edge, number][] = [['left', (x - left) / width], ['right', (left + width - x) / width], ['top', (y - top) / height], ['bottom', (top + height - y) / height]];
    return distances.reduce((nearest, next) => next[1] < nearest[1] ? next : nearest)[0];
  }
}
