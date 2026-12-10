import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {existing, labelled} from '../lib/actors.js';
import {call} from '../lib/dbus.js';
import {click, press, type} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';
import {cancel, eventually, inPopover, open, require, tiles} from './lib/editor.js';

const themesFolder = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'luft', 'themes']));
const exported = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_cache_dir(), 'customise-themes', 'Harbour.luft-theme']));
const named = (name: string) => tiles().some(tile => tile.accessible_name === name);

async function answer(file: Gio.File) {
  await call('org.freedesktop.impl.portal.desktop.rover', '/org/freedesktop/portal/desktop', 'com.lantharos.KestrelChecks.FileChooser', 'Answer', new GLib.Variant('(s)', [file.get_uri()]));
}

async function name(text: string) {
  await eventually(() => global.stage.key_focus instanceof Clutter.Text, 'naming a theme asks for its name');
  type(text);
  press(Clutter.KEY_Return);
}

export async function run() {
  GLib.mkdir_with_parents(exported.get_parent()!.get_path()!, 0o755);
  await open();
  try {
    click(labelled('Themes', existing('kestrel-customise-toolbar'))!);
    await eventually(() => inPopover('Save as theme'), 'Themes offers to keep how everything looks');
    click(inPopover('Save as theme')!);
    await name('Harbour');
    await eventually(() => named('Harbour') && inPopover('Rename'), 'a kept theme joins the themes, with what can be done to it');
    await settled();
    await capture('customise-themes-own');
    click(inPopover('Rename')!);
    await name('Harbour light');
    await eventually(() => named('Harbour light') && !named('Harbour'), 'a theme of one’s own can be renamed');
    click(inPopover('Duplicate')!);
    await eventually(() => named('Harbour light copy'), 'and duplicated');
    await answer(exported);
    click(inPopover('Export')!);
    await eventually(() => exported.query_exists(null) && exported.query_info('standard::size', Gio.FileQueryInfoFlags.NONE, null).get_size() > 0, 'and exported to share');
    click(inPopover('Delete')!);
    await eventually(() => inPopover('Delete for good'), 'deleting asks again');
    click(inPopover('Delete for good')!);
    await eventually(() => !named('Harbour light'), 'and then deletes it');
    await call('com.lantharos.Kestrel', '/com/lantharos/Kestrel/Appearance', 'com.lantharos.Kestrel.Appearance', 'ImportTheme', new GLib.Variant('(s)', [exported.get_uri()]));
    await eventually(() => named('Harbour light'), 'an exported theme opened from Files is imported again');
    await settled();
    await capture('customise-themes-imported');
    require(themesFolder.get_child('harbour-light').query_exists(null), 'into the themes of one’s own');
  } finally {
    await cancel();
  }
}
