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
  const left = clamp(x + (width - panelWidth) / 2, monitor.x + GAP, monitor.x + monitor.width - panelWidth - GAP);
  const below = y + height + GAP;
  const above = y - GAP - panelHeight;
  const top = below + panelHeight <= monitor.y + monitor.height - GAP ? below
    : above >= monitor.y + GAP ? above
    : y + height - GAP - panelHeight;
  panel.y_expand = false;
  panel.set_position(Math.round(left - panel.margin_left - primary.x), Math.round(top - panel.margin_top - primary.y));
}

export function docked(panel: Clutter.Actor): void {
  panel.fixed_position_set = false;
  panel.y_expand = true;
}
