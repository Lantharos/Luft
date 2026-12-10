import Gio from 'gi://Gio';

import {existing, labelled} from '../lib/actors.js';
import {click} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';
import {cancel, customising, eventually, inPopover, open, popover, require} from './lib/editor.js';

const shell = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
const notifications = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
const remembered = () => [shell.get_string('app-icon-style'), shell.get_string('app-icon-tint'), shell.get_boolean('theme-apps'), shell.get_string('wallpaper-shuffle'),
  shell.get_uint('wallpaper-shuffle-every'), notifications.get_boolean('show-in-lock-screen'), shell.get_boolean('lock-screen-content')].join();

async function appIcons() {
  click(labelled('Colour', existing('kestrel-customise-toolbar'))!);
  await eventually(() => inPopover('Tinted icons'), 'Colour offers how app icons are drawn');
  require(!inPopover('Teal')?.mapped, 'tints only show for tinted icons');
  click(inPopover('Tinted icons')!);
  await eventually(() => shell.get_string('app-icon-style') === 'tinted' && inPopover('Teal')?.mapped, 'tinted icons offer their colour');
  click(inPopover('Teal')!);
  await eventually(() => shell.get_string('app-icon-tint') === '#2190a4', 'and take the colour picked');
  const matching = shell.get_boolean('theme-apps');
  click(inPopover('Match other apps')!);
  await eventually(() => shell.get_boolean('theme-apps') !== matching, 'other apps can match');
  await settled();
  await capture('customise-app-icons');
  click(labelled('Colour', existing('kestrel-customise-toolbar'))!);
  await eventually(() => !popover(), 'Colour closes its popover again');
}

async function shuffle() {
  click(existing('kestrel-customise-wallpaper'));
  await eventually(() => inPopover('Shuffle'), 'the wallpaper offers to shuffle');
  require(!inPopover('Hour')?.mapped, 'how often only shows while shuffling');
  click(inPopover('Shuffle')!);
  await eventually(() => shell.get_string('wallpaper-shuffle') !== '' && inPopover('Hour')?.mapped, "Shuffle takes turns with the wallpaper's collection");
  click(inPopover('Day')!);
  await eventually(() => shell.get_uint('wallpaper-shuffle-every') === 1440, 'once a day');
  await settled();
  await capture('customise-wallpaper-shuffle');
  click(inPopover('Shuffle')!);
  await eventually(() => shell.get_string('wallpaper-shuffle') === '', 'and Shuffle stops it again');
  click(existing('kestrel-customise-wallpaper'));
  await eventually(() => !popover(), 'the corner closes its popover again');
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
