import type Clutter from 'gi://Clutter';
import Mtk from 'gi://Mtk';

import * as Main from '../../../../core/main.js';
import type { Geometry } from '../selection/areaCursor.js';

const GAP = 16;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));

export function underSelection(panel: Clutter.Actor, [x, y, width, height]: Geometry): void {
  const index = global.display.get_monitor_index_for_rect(new Mtk.Rectangle({ x, y, width: Math.max(width, 1), height: Math.max(height, 1) }));
  const monitor = Main.layoutManager.monitors[index];
  const primary = Main.layoutManager.primaryMonitor!;
  const [, , outerWidth, outerHeight] = panel.get_preferred_size();
  const panelWidth = outerWidth - panel.margin_left - panel.margin_right;
  const panelHeight = outerHeight - panel.margin_top - panel.margin_bottom;
  const [start, end] = [monitor.x + Math.max(GAP, panel.margin_left), monitor.x + monitor.width - Math.max(GAP, panel.margin_right)];
  const [ceiling, floor] = [monitor.y + Math.max(GAP, panel.margin_top), monitor.y + monitor.height - Math.max(GAP, panel.margin_bottom)];
  const left = clamp(x + (width - panelWidth) / 2, start, end - panelWidth);
  const below = y + height + GAP;
  const above = y - GAP - panelHeight;
  const top = below + panelHeight <= floor ? below
    : above >= ceiling ? above
    : Math.min(y + height - GAP, floor) - panelHeight;
  panel.y_expand = false;
  panel.set_position(Math.round(left - panel.margin_left - primary.x), Math.round(top - panel.margin_top - primary.y));
}

export function docked(panel: Clutter.Actor): void {
  panel.fixed_position_set = false;
  panel.y_expand = true;
}
