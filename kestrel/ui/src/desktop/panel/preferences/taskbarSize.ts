import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { reloadStylesheet } from '../../../appearance/kestrelTheme.js';

Gio._promisify(Gio.File.prototype, 'replace_contents_async');

const encoder = new TextEncoder();

export const SMALLEST = 40;
export const LARGEST = 56;
const DETENTS = [SMALLEST, 48, LARGEST];

const ANCHORS = {
  button: [34, 40, 48],
  icon: [26, 28, 32],
  artwork: [21, 25, 30],
  plate: [22, 28, 34],
  buttonRadius: [10, 12, 14],
  padding: [6, 8, 10],
  trayPadding: [6, 7, 10],
  clock: [12, 12, 13],
  verticalClock: [11, 11, 12],
};

export type TaskbarSize = { thickness: number } & Record<keyof typeof ANCHORS, number>;

function between(values: number[], thickness: number): number {
  const upper = Math.min(DETENTS.length - 1, Math.max(1, DETENTS.findIndex(detent => detent >= thickness)));
  const [from, to] = [DETENTS[upper - 1], DETENTS[upper]];
  const progress = (thickness - from) / (to - from);
  return values[upper - 1] + (values[upper] - values[upper - 1]) * progress;
}

export function taskbarSize(stored: number): TaskbarSize {
  const thickness = Math.min(LARGEST, Math.max(SMALLEST, Math.round(stored)));
  const at = (values: number[]) => Math.round(between(values, thickness));
  const around = Math.round((thickness - between(ANCHORS.button, thickness)) / 2);
  return {
    thickness,
    button: thickness - around * 2,
    icon: at(ANCHORS.icon),
    artwork: at(ANCHORS.artwork),
    plate: at(ANCHORS.plate),
    buttonRadius: at(ANCHORS.buttonRadius),
    padding: at(ANCHORS.padding),
    trayPadding: at(ANCHORS.trayPadding),
    clock: Math.round(between(ANCHORS.clock, thickness) * 4) / 4,
    verticalClock: Math.round(between(ANCHORS.verticalClock, thickness) * 4) / 4,
  };
}

export function taskbarSizeStylesheet({ button, buttonRadius, padding, trayPadding, clock, verticalClock }: TaskbarSize): string {
  const sized = '.kestrel-taskbar-sized';
  const vertical = `.kestrel-taskbar-vertical${sized}`;
  return `${sized} .kestrel-status-button { height: ${button}px; padding: 0 ${padding}px; }
${sized} .kestrel-extension-element { padding: 0 ${padding}px; }
${sized} .kestrel-task-button, ${sized} .kestrel-status-button, ${sized} .kestrel-extension-element, ${sized} .kestrel-task-attention { border-radius: ${buttonRadius}px; }
${sized} .kestrel-tray-button { padding: 0 ${trayPadding}px; }
${sized} .kestrel-clock { font-size: ${clock}px; }
${vertical} .kestrel-status-button { width: ${button}px; height: auto; padding: ${padding}px 0; }
${vertical} .kestrel-extension-element { padding: ${padding}px 0; }
${vertical} .kestrel-tray-button { padding: ${trayPadding}px 0; }
${vertical} .kestrel-clock { font-size: ${verticalClock}px; }
`;
}

export function followTaskbarSize(kestrel: Gio.Settings): () => void {
  const directory = GLib.build_filenamev([GLib.get_user_runtime_dir(), 'kestrel', GLib.getenv('WAYLAND_DISPLAY')!]);
  const stylesheet = Gio.File.new_for_path(GLib.build_filenamev([directory, 'taskbar-size.css']));
  let generation = 0;
  let disposed = false;
  const follow = async () => {
    const version = ++generation;
    GLib.mkdir_with_parents(directory, 0o700);
    const css = taskbarSizeStylesheet(taskbarSize(kestrel.get_int('taskbar-size')));
    await stylesheet.replace_contents_async(encoder.encode(css), null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null);
    if (!disposed && version === generation) reloadStylesheet(stylesheet);
  };
  const id = kestrel.connect('changed::taskbar-size', () => { void follow(); });
  void follow();
  return () => {
    disposed = true;
    kestrel.disconnect(id);
  };
}
