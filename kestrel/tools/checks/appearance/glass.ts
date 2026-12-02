import Gio from 'gi://Gio';
import type Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import {dismissImmediately, Main, toggleSurface} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {setPowerProfile} from '../desktop/lib/playthings.js';
import {descendants, named} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {fixture, outputLines, spawn, stop, waitForWindow} from '../lib/processes.js';
import {capture, captureFrame} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';

const {require, eventually} = checks('glass');
const KINDS = ['taskbar', 'surfaces', 'windows'] as const;
const KEYS = [...KINDS, 'blurs', 'wallpaper-on-power-saver', 'rina-frost'];
const BACKDROP_COLOR = 'd02020';
const EDGE_COLOR = '2020d0';
const EDGE_OFFSET = 40;
const EDGE_SIDE = 6;
const SHARP_EDGE = 150;
const REDDISH = 60;
const NIKO_REDDISH = 30;
const SURFACE_DISTANCE = 24;
const CLIENT_TINT = [0x18, 0x24, 0x30];
const CLIENT_ALPHA = 0x60 / 255;

type Kind = (typeof KINDS)[number];

const settings = new Gio.Settings({schema_id: 'com.lantharos.kestrel.glass'});
const interfaceSettings = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
const backdrops = () => descendants(global.stage).flatMap(actor => actor.mapped ? actor.get_effects() : [])
  .filter((effect): effect is Shell.BlurEffect => effect instanceof Shell.BlurEffect && effect.mode === Shell.BlurMode.BACKGROUND);
const taskbarGlass = () => named('kestrel-panel')!.get_effects().find((effect): effect is Shell.BlurEffect => effect instanceof Shell.BlurEffect)!;

async function pixelOf(window: Meta.Window, dx = 0) {
  const frame = window.get_frame_rect();
  const shot = await captureFrame({x: frame.x + Math.round(frame.width / 2) + dx, y: frame.y + Math.round(frame.height / 2), width: 1, height: 1});
  const [red, green, blue] = shot.pixbuf.get_pixels();
  return [red, green, blue];
}

const centerOf = (window: Meta.Window) => pixelOf(window);
const redness = ([red, green, blue]: number[]) => red - Math.max(green, blue);
const edgeContrast = async (window: Meta.Window) =>
  redness(await pixelOf(window, EDGE_OFFSET - EDGE_SIDE)) - redness(await pixelOf(window, EDGE_OFFSET + EDGE_SIDE));
const reddish = (color: number[]) => redness(color) > REDDISH;

function nearSurface(color: number[]) {
  const [{red, green, blue}] = global.compositor.get_glass_surface();
  const expected = [red, green, blue].map((channel, index) => channel * (1 - CLIENT_ALPHA) + CLIENT_TINT[index]);
  return Math.max(...expected.map((channel, index) => Math.abs(channel - color[index]))) < SURFACE_DISTANCE;
}

function choose(styles: Partial<Record<Kind, 'luca' | 'maris' | 'niko' | 'rina'>>, blurs: 'everything' | 'wallpaper' = 'everything') {
  for (const kind of KINDS) settings.set_string(kind, styles[kind] ?? 'luca');
  settings.set_string('blurs', blurs);
}

async function glassClient(title: string, glass: string[] = []) {
  const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
  const process = spawn(['python3', fixture('clients', 'wayland', 'blurClient.py'), title, '520', '360', ...glass], {flags: Gio.SubprocessFlags.STDOUT_PIPE});
  const materials = outputLines(process);
  const window = await waitForWindow(title);
  window.move_frame(true, area.x + Math.round(area.width / 2), area.y + Math.round(area.height / 4));
  window.raise();
  return {process, window, materials};
}

async function captureSurfaces(name: string) {
  await capture(`glass-${name}-desktop`);
  toggleSurface('gust');
  await settled();
  await capture(`glass-${name}-gust`);
  dismissImmediately();
  await settled();
}

async function checkAppMaterials() {
  choose({});
  const rina = await glassClient('Asks for Rina', ['window', 'rina']);
  await eventually(() => rina.materials.at(-1) === 'rina', 'an app asking for Rina hears it has Rina');
  await stop(rina.process);

  const niko = await glassClient('Asks for Niko', ['window', 'niko']);
  await eventually(() => niko.materials.at(-1) === 'niko', 'an app asking for Niko hears it has Niko');
  await stop(niko.process);

  const asking = await glassClient('Asks for Maris', ['window', 'maris']);
  await eventually(() => asking.materials.at(-1) === 'maris', 'an app asking for Maris hears it has Maris');
  await settled();
  require(nearSurface(await centerOf(asking.window)), 'an app asking for Maris gets Maris while people chose Luca');
  await stop(asking.process);

  const transient = await glassClient('Transient', ['transient', 'user']);
  await eventually(() => transient.materials.at(-1) === 'luca', 'a transient surface starts with the Luca of panels and menus');
  settings.set_string('surfaces', 'maris');
  await eventually(() => transient.materials.at(-1) === 'maris', 'a transient surface follows panels and menus to Maris');
  settings.set_string('windows', 'maris');
  settings.set_string('surfaces', 'luca');
  await eventually(() => transient.materials.at(-1) === 'luca', 'a transient surface stays with panels and menus, not app windows');
  settings.set_string('surfaces', 'niko');
  await eventually(() => transient.materials.at(-1) === 'niko', 'a transient surface follows panels and menus to Niko');
  await stop(transient.process);
}

async function edgeBehind(glass: Meta.Window) {
  const frame = glass.get_frame_rect();
  const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
  const x = frame.x + Math.round(frame.width / 2) + EDGE_OFFSET;
  const process = spawn(['python3', fixture('clients', 'wayland', 'decorationClient.py'), 'client', 'Edge', EDGE_COLOR]);
  const edge = await waitForWindow('Edge');
  edge.move_resize_frame(true, x, area.y, area.x + area.width - x, area.height);
  glass.raise();
  await settled();
  return process;
}

async function checkRinaOptics(glass: Meta.Window) {
  const edge = await edgeBehind(glass);
  require(await edgeContrast(glass) > SHARP_EDGE, 'Rina glass on an app window shows what is behind its middle sharp');
  settings.set_string('windows', 'luca');
  await eventually(async () => await edgeContrast(glass) < SHARP_EDGE, 'Luca glass on an app window blurs what Rina shows sharp');
  settings.set_string('windows', 'rina');
  await eventually(async () => await edgeContrast(glass) > SHARP_EDGE, 'app windows turn back to clear Rina');
  settings.set_double('rina-frost', 1);
  await eventually(async () => await edgeContrast(glass) < SHARP_EDGE, 'Rina glass on an app window frosts as its frost is turned up');
  settings.reset('rina-frost');
  await stop(edge);
}

async function checkPowerSaver(glass: Meta.Window) {
  choose({taskbar: 'maris'});
  await eventually(() => taskbarGlass().style === Shell.BlurStyle.MARIS, 'the taskbar turns to Maris');
  await setPowerProfile('power-saver');
  await eventually(async () => !reddish(await centerOf(glass)), 'power saver makes Luca on app windows blur only the wallpaper');
  require(taskbarGlass().style === Shell.BlurStyle.MARIS, 'power saver leaves Maris alone');
  await setPowerProfile('balanced');
  await eventually(async () => reddish(await centerOf(glass)), 'leaving power saver brings back Luca that blurs everything');

  settings.set_boolean('wallpaper-on-power-saver', false);
  await setPowerProfile('power-saver');
  await settled();
  require(reddish(await centerOf(glass)), 'Luca keeps blurring everything in power saver when asked to');
}

export async function run() {
  try {
    const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
    spawn(['python3', fixture('clients', 'wayland', 'decorationClient.py'), 'client', 'Backdrop', BACKDROP_COLOR]);
    const backdrop = await waitForWindow('Backdrop');
    backdrop.move_resize_frame(true, area.x, area.y, area.width, area.height);
    const glass = await glassClient('Glass');
    await settled();

    await eventually(() => backdrops().length > 0 && backdrops().every(effect => effect.style === Shell.BlurStyle.NIKO_WALLPAPER),
      'glass starts as Niko over the wallpaper everywhere');
    require(redness(await centerOf(glass.window)) < NIKO_REDDISH, 'Niko glass on an app window starts out showing the wallpaper instead of the window behind it');

    choose({});
    await eventually(() => backdrops().every(effect => effect.style === Shell.BlurStyle.LUCA), 'every kind of glass turns to Luca');
    require(reddish(await centerOf(glass.window)), 'Luca glass on an app window blurs the window behind it');
    await captureSurfaces('luca');

    choose({}, 'wallpaper');
    await eventually(() => backdrops().length > 0 && backdrops().every(effect => effect.style === Shell.BlurStyle.WALLPAPER),
      'Luca glass that blurs only the wallpaper shows the blurred wallpaper');
    await settled();
    require(!reddish(await centerOf(glass.window)), 'Luca glass on an app window that blurs only the wallpaper shows the wallpaper instead of the window behind it');
    await captureSurfaces('wallpaper');

    choose({taskbar: 'maris', surfaces: 'maris', windows: 'maris'});
    await eventually(() => backdrops().every(effect => effect.style === Shell.BlurStyle.MARIS), 'every kind of glass turns to Maris');
    await settled();
    require(nearSurface(await centerOf(glass.window)), 'Maris glass on an app window is the surface colour');
    await captureSurfaces('maris');

    choose({windows: 'maris'}, 'wallpaper');
    await eventually(() => taskbarGlass().style === Shell.BlurStyle.WALLPAPER, 'the taskbar blurs only the wallpaper while app windows are Maris');
    await settled();
    require(nearSurface(await centerOf(glass.window)), 'app windows stay Maris while glass blurs only the wallpaper');

    interfaceSettings.set_string('color-scheme', 'prefer-dark');
    choose({taskbar: 'niko', surfaces: 'niko', windows: 'niko'});
    await eventually(() => backdrops().every(effect => effect.style === Shell.BlurStyle.NIKO), 'every kind of glass turns to Niko');
    await settled();
    require(redness(await centerOf(glass.window)) > NIKO_REDDISH, 'Niko glass on an app window blurs the window behind it');
    await captureSurfaces('niko');

    choose({taskbar: 'niko', surfaces: 'niko', windows: 'niko'}, 'wallpaper');
    await eventually(() => backdrops().every(effect => effect.style === Shell.BlurStyle.NIKO_WALLPAPER),
      'Niko glass blurs only the wallpaper when asked to');
    await settled();
    require(redness(await centerOf(glass.window)) < NIKO_REDDISH, 'Niko glass on an app window shows the wallpaper instead of the window behind it while glass blurs only the wallpaper');
    interfaceSettings.reset('color-scheme');

    choose({taskbar: 'rina', surfaces: 'rina', windows: 'rina'});
    await eventually(() => backdrops().every(effect => effect.style === Shell.BlurStyle.RINA), 'every kind of glass turns to Rina');
    await settled();
    require(reddish(await centerOf(glass.window)), 'Rina glass on an app window shows the window behind it');
    await checkRinaOptics(glass.window);
    await captureSurfaces('rina');
    settings.set_double('rina-frost', 0.6);
    await eventually(() => backdrops().every(effect => Math.abs(effect.frost - 0.6) < 0.01), 'Rina glass frosts as its frost is turned up, without a restart');
    await captureSurfaces('rina-frosted');
    settings.reset('rina-frost');
    await eventually(() => backdrops().every(effect => effect.frost === 0), 'Rina glass turns clear again');

    choose({taskbar: 'rina', surfaces: 'rina', windows: 'rina'}, 'wallpaper');
    await eventually(() => backdrops().every(effect => effect.style === Shell.BlurStyle.RINA_WALLPAPER),
      'Rina glass blurs only the wallpaper when asked to');
    await settled();
    require(!reddish(await centerOf(glass.window)), 'Rina glass on an app window shows the wallpaper instead of the window behind it while glass blurs only the wallpaper');

    if (global.display.get_monitor_scale(Main.layoutManager.primaryIndex) === 1) {
      await checkAppMaterials();
      await checkPowerSaver(glass.window);
    }
    await stop(glass.process);
  } finally {
    await setPowerProfile('balanced');
    for (const key of KEYS) settings.reset(key);
    interfaceSettings.reset('color-scheme');
  }
}
