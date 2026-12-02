import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import type St from 'gi://St';

import {existing, labelled, named, shown, styled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {call} from '../lib/dbus.js';
import {click, press} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';

const {require, eventually} = checks('lock screen editor');

const KEYS = ['lock-screen-clock', 'lock-screen-date', 'lock-screen-material', 'lock-screen-transition', 'lock-screen-widgets'];

const shell = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
const editor = () => named('kestrel-lock-editor');
const inEditor = (text: string) => labelled(text, existing('kestrel-lock-editor'))!;
const time = () => existing('kestrel-lock-time', existing('kestrel-lock-editor')) as St.Label;
const baked = () => !styled('kestrel-lock-picture', existing('kestrel-lock-drawer')).length;
const showing = (text: string) => shown(labelled(text, existing('kestrel-lock-drawer'))) && baked();

async function open() {
  await call('com.lantharos.Kestrel', '/com/lantharos/Kestrel/Appearance', 'com.lantharos.Kestrel.Appearance', 'EditLockScreen');
  await eventually(() => shown(editor()) && editor()!.opacity === 255, 'Settings opens the lock screen editor');
  await settled();
}

async function tapClock() {
  const before = time().style;
  click(time());
  await eventually(() => time().style !== before, 'tapping the clock shows the next clock style');
  require(shell.get_string('lock-screen-clock') === 'monument', 'the lock screen keeps its clock until the edit is done');
  await capture('lock-editor');
}

async function pick(tab: string, choice: string, name: string) {
  click(inEditor(tab));
  await eventually(() => showing(choice), `the ${tab.toLowerCase()} choices show their previews`, 15000);
  await settled();
  click(inEditor(choice));
  await capture(name);
}

async function cancel() {
  await open();
  click(time());
  press(Clutter.KEY_Escape);
  await eventually(() => !editor(), 'Escape closes the editor');
  require(shell.get_string('lock-screen-clock') === 'centered', 'closing without Done keeps the lock screen as it was');
}

export async function run() {
  try {
    await open();
    await tapClock();
    await pick('Clock', 'Date below', 'lock-editor-clock');
    await pick('Glass', 'Maris', 'lock-editor-glass');
    await pick('Picture', 'Wallpaper', 'lock-editor-picture');
    await pick('Widgets', 'Moon', 'lock-editor-widgets');
    click(inEditor('Done'));
    await eventually(() => !editor(), 'Done closes the editor');
    require(shell.get_string('lock-screen-clock') === 'centered' && shell.get_string('lock-screen-material') === 'maris', 'Done keeps the edited look');
    require(shell.get_strv('lock-screen-widgets').at(-1) === 'moon-phase', 'a widget added in the editor joins the lock screen');
    await cancel();
  } finally {
    if (editor()) press(Clutter.KEY_Escape);
    for (const key of KEYS) shell.reset(key);
  }
}
