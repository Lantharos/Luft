import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';
import {customise} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {existing, labelled, named, shown, styled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {centerOf, click, drag, moveTo, press, scroll, type, type Point} from '../lib/input/input.js';
import {gjs, stop, waitForWindow} from '../lib/processes.js';
import {capture} from '../lib/screenshots.js';
import {settled, waitUntil} from '../lib/wait.js';

const {require, eventually} = checks('customising');

const background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
const shell = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
const desktop = new Gio.Settings({schema_id: 'com.lantharos.kestrel.desktop'});
const appearance = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
const customising = () => named('kestrel-customise');
const popover = () => named('kestrel-customise-popover');
const inPopover = (name: string) => popover() ? labelled(name, popover()!) : null;
const tiles = () => styled('kestrel-lock-choice', popover()!).filter(tile => tile.accessible_name);
const island = () => existing('kestrel-panel').get_children().find(child => child.name?.startsWith('kestrel-island-') && child.visible && !named('kestrel-taskbar-clock', child))!;
const checkedRing = () => styled('kestrel-edit-ring', customising()!).some(ring => ring.has_style_pseudo_class('checked'));
const wallpaperPoint = (): Point => [global.stage.width * 0.78, global.stage.height * 0.62];

async function open() {
  customise();
  await eventually(() => shown(customising()), 'Customise opens');
  await settled();
  require(!popover(), 'nothing is picked when customising starts');
  await capture('customise');
}

async function deselect() {
  press(Clutter.KEY_Escape);
  await eventually(() => !popover() && !checkedRing(), 'Escape lets go of what was picked');
}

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
  scroll(Clutter.ScrollDirection.DOWN, wallpaperPoint());
  await eventually(() => background.get_string('picture-options') === 'scaled', 'scrolling down on the wallpaper fits it on the screen');
  scroll(Clutter.ScrollDirection.UP, wallpaperPoint());
  await eventually(() => background.get_string('picture-options') === 'zoom', 'and scrolling up fills the screen again');
  const [x, y] = wallpaperPoint();
  await drag([x, y], [x + 160, y + 90]);
  await eventually(() => (shell.get_value('wallpaper-focus-dark').deepUnpack() as [number, number])[0] < 0.5, 'dragging the wallpaper shows another part of it');
}

async function taskbar() {
  await eventually(() => shown(named('kestrel-customise-handle')), 'the taskbar has a handle on its inner edge');
  const size = shell.get_int('taskbar-size');
  const [x, y] = centerOf(existing('kestrel-customise-handle'));
  await drag([x, y], [x, y - 40]);
  await eventually(() => shell.get_int('taskbar-size') > size, 'dragging the handle makes the taskbar thicker');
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
  await drag(centerOf(styled('kestrel-arrange-handle', customising()!).find(shown)!), [global.stage.width / 2, 40]);
  await eventually(() => !shell.get_value('taskbar-arrangement').equal(arranged), 'dragging an island by its handle moves it to another spot');
  await settled();
  await capture('customise-taskbar-island');
  await deselect();
  await drag(centerOf(island()), [12, global.stage.height / 2]);
  await eventually(() => (shell.get_value('taskbar-arrangement').recursiveUnpack() as [string, string[]][]).some(([place]) => place.startsWith('left')),
    'dragging the taskbar to an edge moves it there');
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
  await settled();
  require(!popover(), 'clicking the app picks nothing');
  await capture('customise-window');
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
  click(inPopover('Large icons')!);
  await eventually(() => desktop.get_string('size') === 'large', 'icons grow from their options');
  const add = existing('kestrel-widgets-add');
  await eventually(() => !styled('kestrel-desktop-icon').some(icon => icon.mapped && overlaps(icon, add)), 'icons keep clear of the tile for adding a widget');
  await settled();
  await capture('customise-icons');
  await deselect();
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
  await settled();
  await capture('customise-lock-screen');
  click(labelled('Desktop', existing('kestrel-customise-toolbar'))!);
  await eventually(() => named('kestrel-lock-editor')!.opacity === 0, 'and back to the desktop');
}

export async function run() {
  const before = {picture: background.get_string('picture-uri'), fit: background.get_string('picture-options'), style: shell.get_string('taskbar-style'),
    size: shell.get_int('taskbar-size'), arrangement: shell.get_value('taskbar-arrangement'), corners: shell.get_boolean('rounded-window-corners'),
    scale: appearance.get_double('text-scaling-factor'), font: appearance.get_string('font-name'), icons: desktop.get_boolean('icons'), iconSize: desktop.get_string('size')};
  const app = gjs('clients/windows/window.js');
  await waitForWindow('Kestrel window check');
  await settled();
  const workArea = () => global.workspace_manager.get_active_workspace().get_work_area_for_monitor(global.display.get_primary_monitor());
  const resting = workArea();
  try {
    await open();
    require(workArea().equal(resting), 'lifting the desktop leaves the room windows and widgets get as it was');
    await wallpaper();
    await taskbar();
    await liveWindow();
    await text();
    await icons();
    await themes();
    await lockScreen();
    click(labelled('Cancel', customising()!)!);
    await waitUntil(() => !customising(), 'Cancel leaves customising');
    require(background.get_string('picture-uri') === before.picture && background.get_string('picture-options') === before.fit &&
      shell.get_string('taskbar-style') === before.style && shell.get_int('taskbar-size') === before.size &&
      shell.get_value('taskbar-arrangement').equal(before.arrangement) && shell.get_boolean('rounded-window-corners') === before.corners &&
      appearance.get_double('text-scaling-factor') === before.scale && appearance.get_string('font-name') === before.font && desktop.get_boolean('icons') === before.icons && desktop.get_string('size') === before.iconSize,
    'Cancel puts everything back as it was');
    await settled();
    require(workArea().equal(resting), 'and leaves the room windows and widgets get as it was');
  } finally {
    if (customising()) press(Clutter.KEY_Escape);
    await stop(app);
  }
}
