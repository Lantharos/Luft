import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type {LuftApp} from '../../../lib/apps/luftApp.js';
import type {Query} from '../../../lib/apps/probe.js';
import {checks} from '../../../lib/check.js';
import {type} from '../../../lib/input/input.js';
import {changes} from '../../lib/apps.js';
import {show} from '../navigation.js';

const NAME = 'Evening';
const THEME = GLib.build_filenamev([GLib.get_user_data_dir(), 'luft', 'themes', 'evening']);
const AT = {
  concrete: {role: 'button', name: 'Concrete'},
  undo: {role: 'button', name: 'Undo'},
  save: {role: 'button', name: 'Save as theme'},
  name: {role: 'textbox', name: 'Name'},
  confirm: {role: 'button', name: 'Save'},
  saved: {role: 'button', name: NAME},
  more: {role: 'button', name: `More for ${NAME}`},
  delete: {role: 'menuitem', name: 'Delete'},
  deleteConfirm: {role: 'button', name: 'Delete'},
} satisfies Record<string, Query>;

const {eventually} = checks('Luft app');

const click = (app: LuftApp, control: Query, label: string) => changes(app, label, async () => app.click(await app.find(control)));

export async function checkThemes(app: LuftApp) {
  const kestrel = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
  const rounded = kestrel.get_boolean('rounded-window-corners');
  const accent = kestrel.get_string('accent');
  const shuffled = kestrel.get_user_value('wallpaper-shuffled');
  await show(app, 'appearance');

  try {
    (await click(app, AT.concrete, 'clicking Concrete applies it')).save('settings-theme-applied');
    await eventually(() => !kestrel.get_boolean('rounded-window-corners') && kestrel.get_string('accent') === 'white' && kestrel.get_string('app-icon-style') === 'monochrome', 'Concrete squares the corners, whitens the accent and greys the icons');
    await click(app, AT.undo, 'Undo puts the look back');
    await eventually(() => kestrel.get_boolean('rounded-window-corners') === rounded && kestrel.get_string('accent') === accent, 'Undo restores the corners and accent');
  } finally {
    if (shuffled) kestrel.set_value('wallpaper-shuffled', shuffled);
    else kestrel.reset('wallpaper-shuffled');
  }

  (await click(app, AT.save, 'Save as theme asks for a name')).save('settings-theme-save');
  app.click(await app.find(AT.name));
  type(NAME);
  await click(app, AT.confirm, 'saving adds the theme');
  await app.find(AT.saved);
  await eventually(() => GLib.file_test(GLib.build_filenamev([THEME, 'theme.json']), GLib.FileTest.EXISTS), 'the saved theme is written to the themes folder');

  await click(app, AT.more, 'the theme menu opens');
  await click(app, AT.delete, 'Delete asks first');
  await click(app, AT.deleteConfirm, 'confirming deletes the theme');
  await eventually(() => !GLib.file_test(THEME, GLib.FileTest.EXISTS), 'the deleted theme leaves the themes folder');
  await app.waitUntil(async () => !(await app.all(AT.saved)).length, 'the deleted theme leaves the row');
}
