import type Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import {desktopIcons, desktopWidgets, Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {named, styled, textOf} from '../../lib/actors.js';
import {captureNow} from '../../lib/screenshots.js';

const SHOTS: Record<number, string> = {1: 'handover-first-frame', 4: 'handover-slide-begins', 10: 'handover-sliding'};
const LAST_SHOT = 10;

export interface Uncovered {
  icons: string[];
  widgetContent: string[];
  taskbarInPlace: boolean;
  taskbarApps: number;
  captures: Promise<void>[];
}

let uncovered: Uncovered | null = null;

/** What the desktop showed in the first frame of the glass sliding away at session start, when this session started that way. */
export const handover = () => uncovered;

function inPlace(actor: Clutter.Actor | null): boolean {
  if (!actor?.mapped || actor.opacity < 255) return false;
  const [x, y] = actor.get_transformed_position();
  const [width, height] = actor.get_transformed_size();
  const monitor = Main.layoutManager.primaryMonitor!;
  return x >= monitor.x && y >= monitor.y && x + width <= monitor.x + monitor.width && y + height <= monitor.y + monitor.height;
}

function record(): Uncovered {
  const icons = (desktopIcons()?.get_children() ?? []).filter(icon => icon.mapped && (icon as St.Widget).has_style_class_name?.('kestrel-desktop-icon'));
  const widgets = desktopWidgets();
  const panel = named('kestrel-panel');
  return {
    icons: icons.map(icon => icon.accessible_name),
    widgetContent: widgets?.mapped ? styled('kestrel-widget-level', widgets).filter(label => label.mapped).map(label => textOf(label) ?? '') : [],
    taskbarInPlace: inPlace(panel),
    taskbarApps: panel ? styled('kestrel-task-button', panel).filter(button => button.mapped).length : 0,
    captures: [],
  };
}

function watch() {
  const id = Main.layoutManager.connect('startup-uncovering', () => {
    Main.layoutManager.disconnect(id);
    let frame = 0;
    const painted = global.stage.connect('after-paint', () => {
      frame++;
      if (frame === 1) uncovered = record();
      if (SHOTS[frame]) uncovered!.captures.push(captureNow(SHOTS[frame]));
      if (frame === LAST_SHOT) global.stage.disconnect(painted);
    });
  });
}

if (GLib.getenv('KESTREL_CAPTURE_VARIANT') === 'handover') watch();
