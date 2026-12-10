import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import type St from 'gi://St';

import {existing, firstStyled, labelled, named, shown} from '../lib/actors.js';
import {centerOf, click} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {settled, waitUntil} from '../lib/wait.js';
import {cancel, closeSheet, deselect, eventually, inPopover, inSheet, open, popover, require, sheet} from './lib/editor.js';

const background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
const appearance = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
const shell = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
const ADDED = 'Check Pointer';
const added = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'icons', 'check-pointer']));
const themes = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'luft', 'themes']));

function addCursorTheme() {
  const plume = GLib.get_system_data_dirs().map(folder => Gio.File.new_for_path(GLib.build_filenamev([folder, 'icons', 'Plume', 'cursors'])))
    .find(cursors => cursors.query_exists(null))!;
  const cursors = added.get_child('cursors');
  cursors.make_directory_with_parents(null);
  plume.get_child('default').copy(cursors.get_child('default'), Gio.FileCopyFlags.NONE, null, null);
  added.get_child('index.theme').replace_contents(new TextEncoder().encode(`[Icon Theme]\nName=${ADDED}\n`), null, false, Gio.FileCreateFlags.NONE, null);
}

async function fits() {
  click(existing('kestrel-customise-wallpaper'));
  await eventually(() => !!inPopover('Stretch') && !!inPopover('Span across displays'), 'the wallpaper can also be stretched or spanned across displays');
  click(inPopover('Span across displays')!);
  await eventually(() => background.get_string('picture-options') === 'spanned', 'Span spans it');
  click(inPopover('Stretch')!);
  await eventually(() => background.get_string('picture-options') === 'stretched', 'Stretch stretches it');
  await settled();
  await capture('customise-wallpaper-fits');
}

async function wallpaperTheme() {
  click(inPopover('More…')!);
  await waitUntil(sheet, 'More… opens every wallpaper');
  await settled();
  click(inSheet('Theme from this wallpaper')!);
  const name = await waitUntil(() => firstStyled('kestrel-customise-name', sheet()!), 'making a theme from the wallpaper asks for its name');
  (name as St.Entry).text = 'Dune';
  await settled();
  await capture('customise-wallpaper-theme');
  click(inSheet('Save')!);
  await eventually(() => themes.get_child('dune').query_exists(null), 'the wallpaper becomes a theme of its own');
  require(shell.get_string('dark-schedule') === 'off' && background.get_string('picture-uri') === background.get_string('picture-uri-dark'),
    'which wears the wallpaper in both styles, with the style and accent it suggests');
  await eventually(() => !named('kestrel-customise-sheet'), 'and closes the list');
}

async function removeCursorTheme() {
  const sample = await waitUntil(() => shown(named('kestrel-customise-cursor')) ? named('kestrel-customise-cursor') : null, 'the pointer rests on the app');
  click(centerOf(sample));
  await eventually(() => !!inPopover('More…'), 'clicking it shows the cursor themes');
  click(inPopover('More…')!);
  await waitUntil(sheet, 'More… shows every cursor theme');
  require(!!inSheet('Open folder'), 'with the way to the folder cursor themes go in');
  require(!labelled('Remove Plume', sheet()!), 'themes that came with Luft stay');
  click(inSheet(`Remove ${ADDED}`)!);
  await eventually(() => !!inSheet(`Remove ${ADDED} for good`), 'removing an added theme asks again');
  await settled();
  await capture('customise-cursor-remove');
  click(inSheet(`Remove ${ADDED} for good`)!);
  await eventually(() => !added.query_exists(null) && !inSheet(ADDED), 'and then removes it');
  await closeSheet();
  await deselect();
}

export async function run() {
  const before = appearance.get_string('cursor-theme');
  addCursorTheme();
  await open();
  try {
    await fits();
    await wallpaperTheme();
    await removeCursorTheme();
  } finally {
    await cancel();
  }
  require(appearance.get_string('cursor-theme') === before, 'Cancel leaves the cursor as it was');
  require(!popover(), 'and nothing stays picked');
}
