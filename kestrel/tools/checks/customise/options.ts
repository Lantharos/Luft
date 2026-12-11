import Gio from 'gi://Gio';

import {existing, labelled} from '../lib/actors.js';
import {click} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';
import {cancel, closeSheet, customising, deselect, eventually, inPopover, inSheet, open, openMore, require} from './lib/editor.js';

const shell = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
const notifications = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
const remembered = () => [shell.get_string('app-icon-style'), shell.get_string('app-icon-tint'), shell.get_boolean('theme-apps'), shell.get_string('wallpaper-shuffle'),
  shell.get_uint('wallpaper-shuffle-every'), notifications.get_boolean('show-in-lock-screen'), shell.get_boolean('lock-screen-content')].join();

async function appIcons() {
  const dock = existing('kestrel-taskbar-dock');
  const [x, y] = dock.get_transformed_position();
  click([x + 2, y + dock.get_transformed_size()[1] / 2]);
  await eventually(() => inPopover('Tinted icons'), 'picking the island with the apps offers how app icons are drawn');
  require(!inPopover('Teal')?.mapped, 'tints only show for tinted icons');
  click(inPopover('Tinted icons')!);
  await eventually(() => shell.get_string('app-icon-style') === 'tinted' && inPopover('Teal')?.mapped, 'tinted icons offer their colour');
  click(inPopover('Teal')!);
  await eventually(() => shell.get_string('app-icon-tint') === '#2190a4', 'and take the colour picked');
  await settled();
  const matching = shell.get_boolean('theme-apps');
  click(inPopover('Match other apps')!);
  await eventually(() => shell.get_boolean('theme-apps') !== matching, 'other apps can match');
  await settled();
  await capture('customise-app-icons');
  await deselect();
}

async function shuffle() {
  click(existing('kestrel-customise-wallpaper'));
  await eventually(() => inPopover('Shuffle'), 'the wallpaper offers to shuffle');
  click(inPopover('Shuffle')!);
  await eventually(() => shell.get_string('wallpaper-shuffle') !== '', "Shuffle takes turns with the wallpaper's collection");
  await openMore('More… opens every wallpaper', 'customise-wallpaper-library');
  click(inSheet('Day')!);
  await eventually(() => shell.get_uint('wallpaper-shuffle-every') === 1440, 'how often it moves on is there too');
  await settled();
  await capture('customise-wallpaper-shuffle');
  click(inSheet('Shuffle')!);
  await eventually(() => shell.get_string('wallpaper-shuffle') === '' && !inSheet('Day')?.mapped, 'and Shuffle stops it again');
  await closeSheet();
}

async function lockNotifications() {
  click(labelled('Lock screen', existing('kestrel-customise-toolbar'))!);
  const button = await eventually(() => labelled('Notifications', existing('kestrel-customise-toolbar')), 'the lock screen offers its notifications');
  click(button);
  await eventually(() => inPopover('Show what they say'), 'Notifications offers what the lock screen shows of them');
  click(inPopover('Show notifications')!);
  await eventually(() => !notifications.get_boolean('show-in-lock-screen') && !inPopover('Show what they say')?.mapped, 'notifications can stay off the lock screen');
  await settled();
  await capture('customise-lock-notifications');
}

export async function run() {
  const before = remembered();
  await open();
  try {
    await appIcons();
    await shuffle();
    await lockNotifications();
    await cancel();
    require(remembered() === before, 'Cancel puts app icons, shuffling and lock screen notifications back as they were');
  } finally {
    if (customising()) await cancel();
  }
}
