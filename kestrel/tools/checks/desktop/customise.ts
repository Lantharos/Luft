import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';
import {customise} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {existing, labelled, named, shown, styled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {click, moveTo, press, pressButton, releaseButton, type Point} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {pause, settled, waitUntil} from '../lib/wait.js';

const {require, eventually} = checks('customising');

const background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
const shell = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
const scheme = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
const customising = () => named('kestrel-customise');
const toolbar = () => existing('kestrel-customise-toolbar');
const inToolbar = (text: string) => labelled(text, toolbar())!;
const strip = () => toolbar().get_children().find(child => child.visible && styled('kestrel-customise-strip', child).length) ?? null;
const tiles = () => styled('kestrel-lock-choice', toolbar()).filter(tile => tile.accessible_name);

async function open() {
  customise();
  await eventually(() => shown(customising()), 'Customise opens');
  await settled();
  await capture('customise');
  moveTo([global.stage.width * 0.3, global.stage.height * 0.3]);
  await eventually(() => existing('kestrel-customise-hint').opacity === 255, 'pointing at the wallpaper says it can be changed');
  await capture('customise-hint');
}

async function pickWallpaper() {
  const before = background.get_string('picture-uri');
  const [x, y] = [global.stage.width / 2, global.stage.height / 3];
  click([x, y]);
  await eventually(() => !!strip() && tiles().length > 1, 'clicking the wallpaper shows the wallpapers to pick from');
  await settled();
  await capture('customise-wallpaper');
  click(tiles().find(tile => !(tile as St.Button).checked)!);
  await eventually(() => background.get_string('picture-uri') !== before, 'picking a wallpaper changes it right away');
  press(Clutter.KEY_Escape);
  await eventually(() => !strip() && !!inToolbar('Look'), 'Escape goes back to the main tools');
}

async function selectTaskbar() {
  const island = existing('kestrel-panel').get_children().find(child => child.name?.startsWith('kestrel-island-') && child.visible)!;
  moveTo(island);
  await settled();
  await capture('customise-taskbar-hover');
  click(island);
  await eventually(() => !!inToolbar('Islands') && shown(named('kestrel-customise-handle')), 'clicking the taskbar shows its tools and the handle to resize it');
  click(inToolbar('Floating'));
  await eventually(() => shell.get_string('taskbar-style') === 'floating', 'the taskbar can float');
  await settled();
  await capture('customise-taskbar');
  await resizeAndMoveTaskbar();
  press(Clutter.KEY_Escape);
  await eventually(() => !!inToolbar('Look'), 'Escape goes back to the main tools');
}

async function drag(from: Point, to: Point) {
  moveTo(from);
  pressButton();
  for (let step = 1; step <= 12; step++) {
    moveTo([from[0] + (to[0] - from[0]) * step / 12, from[1] + (to[1] - from[1]) * step / 12]);
    await pause(20);
  }
  releaseButton();
  await settled();
}

const centerOf = (actor: Clutter.Actor): Point => {
  const [x, y] = actor.get_transformed_position();
  const [width, height] = actor.get_transformed_size();
  return [x + width / 2, y + height / 2];
};

async function resizeAndMoveTaskbar() {
  const size = shell.get_int('taskbar-size');
  const [x, y] = centerOf(existing('kestrel-customise-handle'));
  await drag([x, y], [x, y - 40]);
  await eventually(() => shell.get_int('taskbar-size') > size, 'dragging the handle makes the taskbar thicker');
  const island = existing('kestrel-panel').get_children().find(child => child.name?.startsWith('kestrel-island-') && child.visible)!;
  await drag(centerOf(island), [12, global.stage.height / 2]);
  await eventually(() => (shell.get_value('taskbar-arrangement').recursiveUnpack() as [string, string[]][]).some(([place]) => place.startsWith('left')), 'dragging the taskbar to an edge moves it there');
  await settled();
  await capture('customise-taskbar-left');
}

async function pickTheme() {
  click(inToolbar('Look'));
  await eventually(() => !!labelled('Concrete', toolbar()), 'Look shows the themes');
  click(inToolbar('Concrete'));
  await eventually(() => !shell.get_boolean('rounded-window-corners') && shell.get_string('accent') === 'white', 'picking a theme changes everything it holds');
  await settled();
  await capture('customise-theme');
  click(inToolbar('Dark'));
  await eventually(() => scheme.get_string('color-scheme') === 'prefer-dark', 'the dark style is a click away');
  await eventually(() => !(inToolbar('Concrete').get_parent()!.get_parent() as St.Button).checked, 'changing anything leaves the theme');
}

async function lockScreen() {
  click(labelled('Lock screen', customising()!)!);
  await eventually(() => shown(named('kestrel-lock-editor')) && named('kestrel-lock-editor')!.opacity === 255, 'the switch shows the lock screen');
  await settled();
  await capture('customise-lock-screen');
  moveTo(existing('kestrel-lock-time', named('kestrel-lock-editor')!));
  await settled();
  await capture('customise-lock-hover');
  click(inToolbar('Clock'));
  await eventually(() => shown(named('kestrel-lock-drawer')), 'a lock screen tab opens its page over the preview');
  await settled();
  await capture('customise-lock-clock');
  click(labelled('Desktop', customising()!)!);
  await eventually(() => named('kestrel-lock-editor')!.opacity === 0, 'and back to the desktop');
}

export async function run() {
  const before = {picture: background.get_string('picture-uri'), style: shell.get_string('taskbar-style'), size: shell.get_int('taskbar-size'), arrangement: shell.get_value('taskbar-arrangement'), corners: shell.get_boolean('rounded-window-corners'), scheme: scheme.get_string('color-scheme')};
  try {
    await open();
    await pickWallpaper();
    await selectTaskbar();
    await pickTheme();
    press(Clutter.KEY_Escape);
    await eventually(() => !!labelled('Lock screen', toolbar()), 'Escape goes back from the look');
    await lockScreen();
    click(labelled('Cancel', customising()!)!);
    await waitUntil(() => !customising(), 'Cancel leaves customising');
    require(background.get_string('picture-uri') === before.picture && shell.get_string('taskbar-style') === before.style && shell.get_int('taskbar-size') === before.size &&
      shell.get_value('taskbar-arrangement').equal(before.arrangement) && shell.get_boolean('rounded-window-corners') === before.corners &&
      scheme.get_string('color-scheme') === before.scheme, 'Cancel puts everything back as it was');
  } finally {
    if (customising()) press(Clutter.KEY_Escape);
  }
}
