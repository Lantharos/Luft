import Cairo from 'cairo';
import type Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import {dismissImmediately} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {children, removeTree, write} from '../../apps/lib/files.js';
import {descendants, named} from '../../lib/actors.js';
import {click, drag, rightClick} from '../../lib/input/input.js';
import {remember} from '../../lib/settings.js';
import {settled, waitUntil} from '../../lib/wait.js';

export const settings = new Gio.Settings({schema_id: 'com.lantharos.kestrel.desktop'});
const KEYS = ['icons', 'home', 'trash', 'drives', 'network', 'arrangement', 'sort', 'size', 'places'];
export const DESKTOP = GLib.build_filenamev([GLib.get_home_dir(), 'Desktop']);
export const DRAG = {steps: 20, interval: 25, hover: 250};

export const onDesktop = (name: string) => GLib.build_filenamev([DESKTOP, name]);
export const layer = () => named('kestrel-desktop-icons');

export function icons(): St.Widget[] {
  return (layer()?.get_children() ?? []).filter((actor): actor is St.Widget => actor instanceof St.Widget && actor.has_style_class_name('kestrel-desktop-icon'));
}

export const iconNamed = (name: string) => icons().find(icon => icon.accessible_name === name) ?? null;
export const names = () => icons().sort((a, b) => a.x - b.x || a.y - b.y).map(icon => icon.accessible_name);
export const selected = () => icons().filter(icon => icon.has_style_pseudo_class('selected')).map(icon => icon.accessible_name).sort();

export async function iconShown(name: string): Promise<St.Widget> {
  return waitUntil(() => {
    const icon = iconNamed(name);
    return icon?.mapped && icon.translation_x === 0 && icon.translation_y === 0 && icon;
  }, `the desktop shows ${name}`);
}

export function picture(path: string) {
  const surface = new Cairo.ImageSurface(Cairo.Format.RGB24, 240, 160);
  const context = new Cairo.Context(surface);
  const gradient = new Cairo.LinearGradient(0, 0, 240, 160);
  gradient.addColorStopRGB(0, 0.93, 0.56, 0.32);
  gradient.addColorStopRGB(1, 0.36, 0.22, 0.62);
  context.setSource(gradient);
  context.paint();
  surface.writeToPNG(path);
}

export function fillDesktop(files: Record<string, string | null>) {
  GLib.mkdir_with_parents(DESKTOP, 0o755);
  for (const [name, contents] of Object.entries(files)) {
    if (contents === null) GLib.mkdir_with_parents(onDesktop(name), 0o755);
    else write(onDesktop(name), contents);
  }
}

export function emptyDesktop() {
  for (const info of children(DESKTOP)) {
    const path = onDesktop(info.get_name());
    if (info.get_file_type() === Gio.FileType.DIRECTORY) removeTree(path);
    else GLib.unlink(path);
  }
}

export async function withDesktop(values: Record<string, boolean | string>, action: () => Promise<void>) {
  const restore = remember(settings, KEYS);
  try {
    for (const [key, value] of Object.entries(values)) {
      if (typeof value === 'boolean') settings.set_boolean(key, value);
      else settings.set_string(key, value);
    }
    settings.set_boolean('icons', true);
    await waitUntil(() => layer()?.mapped, 'turning on desktop icons shows them');
    await action();
  } finally {
    dismissImmediately();
    restore();
    emptyDesktop();
    await waitUntil(() => !layer(), 'turning off desktop icons takes them away');
  }
}

export function menuItem(label: string): Clutter.Actor | null {
  const menu = named('kestrel-context-menu');
  return menu?.visible ? descendants(menu).find(actor => actor instanceof St.Button && actor.accessible_name === label && actor.mapped) ?? null : null;
}

export async function choose(target: Clutter.Actor | [number, number], ...path: string[]) {
  await settled();
  rightClick(target);
  for (const label of path) {
    const item = await waitUntil(() => menuItem(label), `the menu offers ${label}`);
    await settled();
    click(item);
  }
}

export async function dragTo(from: Clutter.Actor, to: Clutter.Actor | [number, number]) {
  await settled();
  await drag(from, to, DRAG);
}
