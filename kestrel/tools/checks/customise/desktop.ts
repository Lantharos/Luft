import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {existing, labelled, named, shown, styled} from '../lib/actors.js';
import {centerOf, click, drag, moveTo, press, pressButton, releaseButton, scroll, type, type Point} from '../lib/input/input.js';
import {gjs, repository, stop, waitForWindow} from '../lib/processes.js';
import {capture, captureNow} from '../lib/screenshots.js';
import {pause, settled, waitUntil} from '../lib/wait.js';
import {beside, cancel, closeSheet, customising, deselect, eventually, inPopover, inSheet, open, openMore, popover, require, tiles} from './lib/editor.js';

const background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
const shell = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
const desktop = new Gio.Settings({schema_id: 'com.lantharos.kestrel.desktop'});
const appearance = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
const island = () => existing('kestrel-panel').get_children().find(child => child.name?.startsWith('kestrel-island-') && child.visible && !named('kestrel-taskbar-clock', child))!;
const places = () => (shell.get_value('taskbar-arrangement').recursiveUnpack() as [string, string[]][]).map(([place]) => place);
const look = () => ['color-scheme', 'dark-schedule', 'accent', 'accent-color'].map(key => (key === 'color-scheme' ? appearance : shell).get_string(key)).join();
const wallpaperPoint = (): Point => [global.stage.width * 0.78, global.stage.height * 0.62];

async function wallpaper() {
  moveTo(wallpaperPoint());
  await settled();
  require(!styled('kestrel-edit-ring', customising()!).length, 'pointing at the wallpaper leaves it as it is');
  click(wallpaperPoint());
  await settled();
  require(!popover(), 'clicking the wallpaper picks nothing');
  click(existing('kestrel-customise-wallpaper'));
  await eventually(() => shown(popover()) && tiles().length > 1, "the wallpaper's picture in the corner shows wallpapers to pick");
  await settled();
  await capture('customise-wallpaper');
  const before = background.get_string('picture-uri');
  click(tiles().find(tile => !(tile as St.Button).checked)!);
  await eventually(() => background.get_string('picture-uri') !== before, 'picking a wallpaper changes it right away');
  click(inPopover('More…')!);
  const sheet = await waitUntil(() => shown(named('kestrel-customise-sheet')) ? named('kestrel-customise-sheet') : null, 'More… opens every wallpaper');
  await settled();
  await capture('customise-wallpapers');
  const others = styled('kestrel-lock-choice', sheet).filter(tile => !(tile as St.Button).checked);
  const chosen = background.get_string('picture-uri');
  click(others[0]);
  await eventually(() => background.get_string('picture-uri') !== chosen && !named('kestrel-customise-sheet'), 'picking one there sets it and closes the list');
  require(background.get_string('picture-uri-dark') === background.get_string('picture-uri'), 'for both styles');
  click(existing('kestrel-customise-wallpaper'));
  await eventually(() => !!inPopover('More…'), 'the wallpaper shows its choices again');
  click(inPopover('More…')!);
  const again = await waitUntil(() => shown(named('kestrel-customise-sheet')) ? named('kestrel-customise-sheet') : null, 'More… opens every wallpaper again');
  click(labelled('Dark', again)!);
  const light = background.get_string('picture-uri');
  await settled();
  const lightName = Gio.File.new_for_uri(light).get_basename()!.replace(/\.[^.]+$/, '');
  click(styled('kestrel-lock-choice', again).find(tile => !(tile as St.Button).checked && tile.accessible_name && tile.accessible_name !== lightName)!);
  await eventually(() => background.get_string('picture-uri-dark') !== light && background.get_string('picture-uri') === light, 'Dark there sets only the dark wallpaper');
  await waitUntil(() => !named('kestrel-customise-sheet'), 'and closes the list');
  scroll(Clutter.ScrollDirection.DOWN, wallpaperPoint());
  await eventually(() => background.get_string('picture-options') === 'scaled', 'scrolling down on the wallpaper fits it on the screen');
  scroll(Clutter.ScrollDirection.UP, wallpaperPoint());
  await eventually(() => background.get_string('picture-options') === 'zoom', 'and scrolling up fills the screen again');
  const [x, y] = wallpaperPoint();
  await drag([x, y], [x + 160, y + 90]);
  await eventually(() => (shell.get_value('wallpaper-focus-dark').deepUnpack() as [number, number])[0] < 0.5, 'dragging the wallpaper shows another part of it');
}

async function resizes(style: string) {
  shell.set_string('taskbar-style', style);
  await settled();
  await eventually(() => shown(named('kestrel-customise-handle')), `the ${style} taskbar has a handle on its inner edge`);
  shell.set_int('taskbar-size', 44);
  await settled();
  const [x, y] = centerOf(existing('kestrel-customise-handle'));
  require(y > global.stage.height / 2, `the ${style} taskbar's handle sits beside it`);
  await drag([x, y], [x, y - 40]);
  await eventually(() => shell.get_int('taskbar-size') > 44, `dragging the handle makes the ${style} taskbar thicker`);
}

function clonesOf(source: (actor: Clutter.Actor) => boolean): Clutter.Clone[] {
  return customising()!.get_children().flatMap(child => child.get_children())
    .filter((child): child is Clutter.Clone => child instanceof Clutter.Clone && !!child.source && source(child.source));
}

/** Moves the pointer from `from` to `to` in steps, pressing it at `from` unless it's already held, and saves a few frames on the way. */
async function carry(from: Point, to: Point, {frames = '', held = false} = {}) {
  moveTo(from);
  if (!held) pressButton();
  await pause(16);
  for (let step = 1; step <= 12; step++) {
    moveTo([from[0] + (to[0] - from[0]) * step / 12, from[1] + (to[1] - from[1]) * step / 12]);
    await pause(16);
    if (frames && step % 4 === 0) await captureNow(`${frames}-${step / 4}`);
  }
  await settled();
}

function barBackground(): Point {
  const panel = existing('kestrel-panel');
  const [left, top] = panel.get_transformed_position();
  const [width, height] = panel.get_transformed_size();
  const islands = panel.get_children().filter(child => child.name?.startsWith('kestrel-island-') && child.visible);
  const covered = (x: number) => islands.some(child => {
    const [ix] = child.get_transformed_position();
    return x >= ix - 8 && x < ix + child.get_transformed_size()[0] + 8;
  });
  let x = left + 12;
  while (covered(x) && x < left + width) x += 8;
  return [x, top + height / 2];
}

async function taskbar() {
  for (const style of ['separate', 'floating', 'bar']) await resizes(style);
  moveTo(island());
  await settled();
  await capture('customise-taskbar-hover');
  click(island());
  await eventually(() => !!inPopover('Floating') && styled('kestrel-arrange-handle', customising()!).length > 0, 'clicking the taskbar shows its shapes and a handle beside each island');
  click(inPopover('Floating')!);
  await eventually(() => shell.get_string('taskbar-style') === 'floating', 'the taskbar can float');
  await settled();
  await capture('customise-taskbar');
  const arranged = shell.get_value('taskbar-arrangement');
    await carry(centerOf(styled('kestrel-arrange-handle', customising()!).find(shown)!), [global.stage.width / 2, 40]);
  const islands = () => existing('kestrel-panel').get_children().filter(child => child.name?.startsWith('kestrel-island-') && child.visible);
  await eventually(() => islands().some(island => island.opacity < 255 && island.get_transformed_position()[1] < 60),
    'a carried island shows where it would land, at the top, while a copy follows the pointer');
  require(clonesOf(actor => islands().includes(actor)).length === 1, 'with one copy under the pointer');
  releaseButton();
  await eventually(() => !shell.get_value('taskbar-arrangement').equal(arranged), 'dropping an island by its handle moves it to that spot');
  await settled();
  await capture('customise-taskbar-island');
  await deselect();
  const before = shell.get_value('taskbar-arrangement');
  const items = (island() as St.Bin).get_child()!;
  await drag(centerOf(items.get_first_child()!), centerOf(items.get_last_child()!));
  await eventually(() => !shell.get_value('taskbar-arrangement').equal(before), 'dragging something on the taskbar rearranges it');
  require(!places().some(place => place.startsWith('left')), 'and leaves the taskbar where it is');
  const panel = existing('kestrel-panel');
  const middle: Point = [global.stage.width / 2, global.stage.height * 0.7];
  await carry(barBackground(), middle, {frames: 'customise-taskbar-moving'});
  const travelling = clonesOf(actor => actor === panel)[0];
  require(!!travelling && travelling.get_transformed_position()[1] < panel.get_transformed_position()[1], 'a copy of the taskbar follows its background while dragged');
  await carry(middle, [12, global.stage.height / 2], {frames: 'customise-taskbar-moving-left', held: true});
  await eventually(() => islands().every(island => island.get_transformed_position()[0] < global.stage.width / 8), 'the taskbar shows where it would land, on the left, before it is dropped');
  require(!places().some(place => place.startsWith('left')), 'without keeping it there yet');
  releaseButton();
  await eventually(() => places().some(place => place.startsWith('left')), 'dropping the taskbar there moves it to that edge');
  await settled();
  await capture('customise-taskbar-left');
}

function overlaps(a: Clutter.Actor, b: Clutter.Actor): boolean {
  const [[ax, ay], [aw, ah], [bx, by], [bw, bh]] = [a.get_transformed_position(), a.get_transformed_size(), b.get_transformed_position(), b.get_transformed_size()];
  return ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah;
}

async function liveWindow() {
  const window = existing('kestrel-customise-window');
  require(window.get_children().some(child => child instanceof Clutter.Clone), 'the app in front is drawn live while customising');
  require(!overlaps(existing('kestrel-widgets-add'), window), 'the tile for adding a widget keeps clear of it');
  click(centerOf(window));
  await eventually(() => inPopover('Maris'), 'clicking the app offers the glass windows are made of');
  await settled();
  await capture('customise-window');
  await deselect();
  click(existing('kestrel-customise-corner-knob'));
  await eventually(() => !!inPopover('Square'), 'clicking the corner knob offers round or square corners');
  click(inPopover('Square')!);
  await eventually(() => !shell.get_boolean('rounded-window-corners'), 'Square squares every window');
  click(inPopover('Round')!);
  await eventually(() => shell.get_boolean('rounded-window-corners'), 'and Round rounds them again');
  await deselect();
}

async function text() {
  const clock = existing('kestrel-taskbar-clock');
  click(clock);
  await eventually(() => !!inPopover('Open Runde') && !!inPopover('More fonts…'), 'clicking the clock shows fonts by name to set everything in');
  await settled();
  const panel = existing('kestrel-panel');
  require(popover()!.get_transformed_position()[0] >= panel.get_transformed_position()[0] + panel.get_transformed_size()[0],
    "with the taskbar on the left, the clock's popover opens beside it rather than over it");
  await capture('customise-text');
  click(inPopover('More fonts…')!);
  const sheet = await waitUntil(() => shown(named('kestrel-customise-sheet')) ? named('kestrel-customise-sheet') : null, 'More fonts… opens every font');
  await eventually(() => styled('kestrel-customise-font-row', sheet).length > 3, 'every installed font is listed');
  type('cantarell');
  await eventually(() => styled('kestrel-customise-font-row', sheet).filter(row => row.visible).length >= 1 &&
    styled('kestrel-customise-font-row', sheet).filter(row => row.visible).every(row => row.accessible_name.toLowerCase().includes('cantarell')), 'typing finds a font by its name');
  await settled();
  await capture('customise-fonts');
  click(styled('kestrel-customise-font-row', sheet).find(row => row.visible)!);
  await eventually(() => appearance.get_string('font-name').startsWith('Cantarell'), 'picking a font there sets everything in it');
  for (let erased = 0; erased < 'cantarell'.length; erased++) press(Clutter.KEY_BackSpace);
  click(labelled('Monospace', sheet)!);
  await eventually(() => styled('kestrel-customise-font-row', sheet).some(row => row.visible) &&
    !styled('kestrel-customise-font-row', sheet).some(row => row.visible && row.accessible_name === 'Cantarell'), 'Monospace lists only fonts for code');
  await settled();
  await capture('customise-fonts-monospace');
  const code = styled('kestrel-customise-font-row', sheet).find(row => row.visible && !(row as St.Button).checked)!;
  click(code);
  await eventually(() => appearance.get_string('monospace-font-name').startsWith(code.accessible_name) && appearance.get_string('font-name').startsWith('Cantarell'),
    'picking one there sets only the font for code');
  press(Clutter.KEY_Escape);
  await eventually(() => !named('kestrel-customise-sheet'), 'Escape closes the fonts');
  const scale = appearance.get_double('text-scaling-factor');
  scroll(Clutter.ScrollDirection.UP, centerOf(clock));
  await eventually(() => appearance.get_double('text-scaling-factor') > scale, 'scrolling up on text makes all of it larger');
}

async function icons() {
  desktop.set_boolean('icons', true);
  const lowest = (mapped: Clutter.Actor[]) => mapped.reduce((low, next) => centerOf(next)[1] > centerOf(low)[1] ? next : low);
  const icon = await waitUntil(() => {
    const mapped = styled('kestrel-desktop-icon').filter(actor => actor.mapped);
    return mapped.length ? lowest(mapped) : null;
  }, 'the desktop shows its icons');
  await settled();
  click(icon);
  await eventually(() => !!inPopover('Large icons'), 'clicking an icon shows how icons can be laid out');
  click(inPopover('Small icons')!);
  await eventually(() => desktop.get_string('size') === 'small', 'icons shrink from their options');
  await deselect();
  scroll(Clutter.ScrollDirection.UP, centerOf(lowest(styled('kestrel-desktop-icon').filter(actor => actor.mapped))));
  await eventually(() => desktop.get_string('size') === 'medium', 'scrolling up over the icons makes them larger');
  await settled();
  scroll(Clutter.ScrollDirection.UP, centerOf(lowest(styled('kestrel-desktop-icon').filter(actor => actor.mapped))));
  await eventually(() => desktop.get_string('size') === 'large', 'and larger');
  await settled();
  click(lowest(styled('kestrel-desktop-icon').filter(actor => actor.mapped)));
  await eventually(() => !!inPopover('Large icons'), 'and the icons are still there to pick');
  const add = existing('kestrel-widgets-add');
  await eventually(() => !styled('kestrel-desktop-icon').some(icon => icon.mapped && overlaps(icon, add)), 'icons keep clear of the tile for adding a widget');
  await settled();
  await capture('customise-icons');
  await deselect();
}

async function pointerSample() {
  const sample = await waitUntil(() => shown(named('kestrel-customise-cursor')) && named('kestrel-customise-cursor')!.content ? named('kestrel-customise-cursor') : null,
    'the pointer rests on the app, drawn in the cursor theme');
  const size = appearance.get_int('cursor-size');
  scroll(Clutter.ScrollDirection.UP, centerOf(sample));
  await eventually(() => appearance.get_int('cursor-size') > size, 'scrolling up on it makes the cursor larger');
  await eventually(() => sample.width > 24, 'and the sample grows with it');
  const window = existing('kestrel-customise-window');
  const [left, top] = window.get_transformed_position();
  const [width, height] = window.get_transformed_size();
  const [x, y] = centerOf(sample);
  require(x > left && x < left + width && y > top && y < top + height, 'the pointer rests on the live app');
  click(centerOf(sample));
  await eventually(() => !!inPopover('Plume'), 'clicking it shows the cursor themes');
  await settled();
  require(beside(sample), "the pointer's popover opens beside it");
  await capture('customise-cursor');
  click(inPopover('More…')!);
  const sheet = await waitUntil(() => shown(named('kestrel-customise-sheet')) ? named('kestrel-customise-sheet') : null, 'More… shows every cursor theme');
  require(!!labelled('Get more cursors', sheet), 'with the way to more');
  await settled();
  await capture('customise-cursors');
  click(labelled('Plume', sheet)!);
  await waitUntil(() => !named('kestrel-customise-sheet'), 'picking a theme there closes the list');
  click(centerOf(sample));
  await eventually(() => !!inPopover(`Pointer size ${size}`), 'the pointer shows its sizes again');
  click(inPopover(`Pointer size ${size}`)!);
  await eventually(() => appearance.get_int('cursor-size') === size, 'a size in its options sets the cursor to it');
  await deselect();
}

async function colour() {
  const harvest = Gio.File.new_for_path(repository('os', 'image', 'files', 'usr', 'share', 'backgrounds', 'luft', 'Landscapes', 'Harvest.jpg')).get_uri();
  for (const key of ['picture-uri', 'picture-uri-dark']) background.set_string(key, harvest);
  click(labelled('Colour', customising()!)!);
  await eventually(() => !!inPopover('Pure black'), 'Colour shows the styles over the toolbar');
  await eventually(() => !!inPopover('From the wallpaper'), "the wallpaper's colours are there to pick");
  click(inPopover('Light')!);
  await eventually(() => appearance.get_string('color-scheme') === 'default' && shell.get_string('dark-schedule') === 'off', 'the light style goes on');
  await settled();
  await capture('customise-colour-light');
  click(inPopover('Dark')!);
  await eventually(() => appearance.get_string('color-scheme') === 'prefer-dark' && !shell.get_boolean('pure-black'), 'the dark style goes on');
  await settled();
  await capture('customise-colour-dark');
  click(inPopover('Auto')!);
  await eventually(() => shell.get_string('dark-schedule') === 'sunset', 'Auto switches at sunset');
  await openMore("Colour's More… shows Auto's schedule", 'customise-colour-more');
  require(shown(inSheet('Sunset to sunrise')), 'Auto switches at sunset and shows its schedule');
  click(inSheet('Set hours')!);
  await eventually(() => shell.get_string('dark-schedule') === 'custom' && shown(inSheet('Dark from')), 'set hours show when dark starts and ends');
  const from = shell.get_double('dark-schedule-from');
  click(labelled('Later', inSheet('Dark from')!.get_parent()!)!);
  await eventually(() => shell.get_double('dark-schedule-from') === (from + 0.5) % 24, 'dark starts half an hour later');
  await settled();
  await capture('customise-colour-auto');
  await closeSheet();
  click(labelled('Colour', customising()!)!);
  await eventually(() => !!inPopover('Dark'), 'Colour opens again');
  click(inPopover('Dark')!);
  await eventually(() => shell.get_string('dark-schedule') === 'off', 'choosing a style turns the schedule off');
  click(inPopover('Custom colour')!);
  const hue = () => existing('kestrel-customise-hue', popover()!);
  await eventually(() => shell.get_string('accent') === 'custom' && shown(hue()), 'a custom colour shows its hues');
  const [x, y] = hue().get_transformed_position();
  const before = shell.get_string('accent-color');
  await drag([x + 12, y + hue().height / 2], [x + hue().width * 0.6, y + hue().height / 2]);
  await eventually(() => shell.get_string('accent-color') !== before, 'dragging along the hues changes the accent');
  await settled();
  await capture('customise-colour-custom');
  press(Clutter.KEY_Escape);
  await eventually(() => !popover(), 'Escape closes the colours');
}

async function themes() {
  click(labelled('Themes', customising()!)!);
  await eventually(() => !!inPopover('Concrete'), 'Themes shows the themes over the toolbar');
  click(inPopover('Concrete')!);
  await eventually(() => !shell.get_boolean('rounded-window-corners') && shell.get_string('accent') === 'white', 'picking a theme changes everything it holds');
  await settled();
  await capture('customise-theme');
  press(Clutter.KEY_Escape);
  await eventually(() => !popover(), 'Escape closes the themes');
}

async function lockScreen() {
  click(labelled('Lock screen', customising()!)!);
  await eventually(() => shown(named('kestrel-lock-editor')) && named('kestrel-lock-editor')!.opacity === 255, 'the switch shows the lock screen');
  moveTo(existing('kestrel-lock-time', named('kestrel-lock-editor')!));
  await settled();
  moveTo(wallpaperPoint());
  await settled();
  await capture('customise-lock-screen');
  click(labelled('Desktop', existing('kestrel-customise-toolbar'))!);
  await eventually(() => named('kestrel-lock-editor')!.opacity === 0, 'and back to the desktop');
}

async function standIn() {
  const settings = Shell.AppSystem.get_default().lookup_app('com.lantharos.settings.desktop')!;
  await open();
  await eventually(() => shown(named('kestrel-customise-window')) && settings.get_windows().length > 0, 'Settings stands in for an app', 20000);
  require(settings.get_windows()[0].get_compositor_private<Clutter.Actor>().opacity === 0, 'out of sight');
  await settled();
  await capture('customise-stand-in');
  click(labelled('Cancel', customising()!)!);
  await eventually(() => !customising() && !settings.get_windows().length, 'and closes once customising ends', 10000);
}

export async function run() {
  const before = {picture: background.get_string('picture-uri'), fit: background.get_string('picture-options'), style: shell.get_string('taskbar-style'),
    size: shell.get_int('taskbar-size'), arrangement: shell.get_value('taskbar-arrangement'), corners: shell.get_boolean('rounded-window-corners'),
    scale: appearance.get_double('text-scaling-factor'), cursor: appearance.get_int('cursor-size'), font: appearance.get_string('font-name'), icons: desktop.get_boolean('icons'), iconSize: desktop.get_string('size'),
    look: look(), code: appearance.get_string('monospace-font-name'), dark: background.get_string('picture-uri-dark')};
  await standIn();
  const app = gjs('clients/windows/window.js');
  await waitForWindow('Kestrel window check');
  await settled();
  const workArea = () => global.workspace_manager.get_active_workspace().get_work_area_for_monitor(global.display.get_primary_monitor());
  const resting = workArea();
  try {
    await open();
    await capture('customise');
    require(workArea().equal(resting), 'lifting the desktop leaves the room windows and widgets get as it was');
    await wallpaper();
    await taskbar();
    await liveWindow();
    await text();
    await icons();
    await pointerSample();
    await colour();
    await themes();
    await lockScreen();
    await cancel();
    require(background.get_string('picture-uri') === before.picture && background.get_string('picture-options') === before.fit &&
      shell.get_string('taskbar-style') === before.style && shell.get_int('taskbar-size') === before.size &&
      shell.get_value('taskbar-arrangement').equal(before.arrangement) && shell.get_boolean('rounded-window-corners') === before.corners &&
      appearance.get_double('text-scaling-factor') === before.scale && appearance.get_string('font-name') === before.font && desktop.get_boolean('icons') === before.icons && desktop.get_string('size') === before.iconSize &&
      look() === before.look && appearance.get_string('monospace-font-name') === before.code && background.get_string('picture-uri-dark') === before.dark && appearance.get_int('cursor-size') === before.cursor,
    'Cancel puts everything back as it was');
    await settled();
    require(workArea().equal(resting), 'and leaves the room windows and widgets get as it was');
  } finally {
    if (customising()) press(Clutter.KEY_Escape);
    await stop(app);
  }
}
