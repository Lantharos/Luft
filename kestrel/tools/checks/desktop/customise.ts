import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';
import {customise} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {existing, labelled, named, shown, styled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {centerOf, click, drag, moveTo, press, scroll, type Point} from '../lib/input/input.js';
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
  await eventually(() => styled('kestrel-edit-ring', customising()!).length > 0, 'pointing at the wallpaper rings it');
  click(wallpaperPoint());
  await eventually(() => shown(popover()) && tiles().length > 1 && checkedRing(), 'clicking the wallpaper picks it and shows wallpapers beside the pointer');
  await settled();
  await capture('customise-wallpaper');
  const before = background.get_string('picture-uri');
  click(tiles().find(tile => !(tile as St.Button).checked)!);
  await eventually(() => background.get_string('picture-uri') !== before, 'picking a wallpaper changes it right away');
  scroll(Clutter.ScrollDirection.DOWN, wallpaperPoint());
  await eventually(() => background.get_string('picture-options') === 'scaled', 'scrolling down on the wallpaper fits it on the screen');
  scroll(Clutter.ScrollDirection.UP, wallpaperPoint());
  await eventually(() => background.get_string('picture-options') === 'zoom', 'and scrolling up fills the screen again');
  const [x, y] = wallpaperPoint();
  await drag([x, y], [x + 160, y + 90]);
  await eventually(() => (shell.get_value('wallpaper-focus-dark').deepUnpack() as [number, number])[0] < 0.5, 'dragging the wallpaper shows another part of it');
  await deselect();
}

async function taskbar() {
  moveTo(island());
  await eventually(() => shown(named('kestrel-customise-handle')), 'pointing at the taskbar shows its handle');
  await settled();
  await capture('customise-taskbar-hover');
  click(island());
  await eventually(() => !!inPopover('Floating') && !!inPopover('Arrange items'), 'clicking the taskbar shows its shapes beside it');
  click(inPopover('Floating')!);
  await eventually(() => shell.get_string('taskbar-style') === 'floating', 'the taskbar can float');
  await settled();
  await capture('customise-taskbar');
  const size = shell.get_int('taskbar-size');
  const [x, y] = centerOf(existing('kestrel-customise-handle'));
  await drag([x, y], [x, y - 40]);
  await eventually(() => shell.get_int('taskbar-size') > size, 'dragging the handle makes the taskbar thicker');
  await drag(centerOf(island()), [12, global.stage.height / 2]);
  await eventually(() => (shell.get_value('taskbar-arrangement').recursiveUnpack() as [string, string[]][]).some(([place]) => place.startsWith('left')),
    'dragging the taskbar to an edge moves it there');
  await settled();
  await capture('customise-taskbar-left');
  await deselect();
}

async function sampleWindow() {
  const window = existing('kestrel-customise-window');
  click(centerOf(window));
  await eventually(() => !!inPopover('Square') && shown(named('kestrel-customise-corner-knob')), 'clicking the sample window shows its corner knob and corners');
  await settled();
  await capture('customise-window');
  const [x, y] = centerOf(existing('kestrel-customise-corner-knob'));
  await drag([x, y], [x - 40, y - 40]);
  await eventually(() => !shell.get_boolean('rounded-window-corners'), 'pulling the corner out squares every window');
  await drag(centerOf(existing('kestrel-customise-corner-knob')), [x + 30, y + 30]);
  await eventually(() => shell.get_boolean('rounded-window-corners'), 'and pushing it in rounds them again');
  await deselect();
}

async function text() {
  const clock = existing('kestrel-taskbar-clock');
  click(clock);
  await eventually(() => !!inPopover('Open Runde'), 'clicking the clock shows fonts to set everything in');
  await settled();
  await capture('customise-text');
  const scale = appearance.get_double('text-scaling-factor');
  scroll(Clutter.ScrollDirection.UP, centerOf(clock));
  await eventually(() => appearance.get_double('text-scaling-factor') > scale, 'scrolling up on text makes all of it larger');
  await deselect();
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
  click(labelled('Desktop', customising()!)!);
  await eventually(() => named('kestrel-lock-editor')!.opacity === 0, 'and back to the desktop');
}

export async function run() {
  const before = {picture: background.get_string('picture-uri'), fit: background.get_string('picture-options'), style: shell.get_string('taskbar-style'),
    size: shell.get_int('taskbar-size'), arrangement: shell.get_value('taskbar-arrangement'), corners: shell.get_boolean('rounded-window-corners'),
    scale: appearance.get_double('text-scaling-factor'), icons: desktop.get_boolean('icons'), iconSize: desktop.get_string('size')};
  try {
    await open();
    await wallpaper();
    await taskbar();
    await sampleWindow();
    await text();
    await icons();
    await themes();
    await lockScreen();
    click(labelled('Cancel', customising()!)!);
    await waitUntil(() => !customising(), 'Cancel leaves customising');
    require(background.get_string('picture-uri') === before.picture && background.get_string('picture-options') === before.fit &&
      shell.get_string('taskbar-style') === before.style && shell.get_int('taskbar-size') === before.size &&
      shell.get_value('taskbar-arrangement').equal(before.arrangement) && shell.get_boolean('rounded-window-corners') === before.corners &&
      appearance.get_double('text-scaling-factor') === before.scale && desktop.get_boolean('icons') === before.icons && desktop.get_string('size') === before.iconSize,
    'Cancel puts everything back as it was');
  } finally {
    if (customising()) press(Clutter.KEY_Escape);
  }
}
