import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import {dismissImmediately, toggleSurface, Main, QuickMenuToggle, QuickToggle} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {named, shown, styled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {call} from '../lib/dbus.js';
import {centerOf, press, type, type Point} from '../lib/input/input.js';
import {gjs, stop} from '../lib/processes.js';
import {capture} from '../lib/screenshots.js';
import {pause, settled} from '../lib/wait.js';
import {tap, touchDown, touchMove, touchUp, twoFingerTap} from './lib/touch.js';

const {require, eventually} = checks('long press');
const FILE_MANAGER = 'com.lantharos.rover.desktop';
const HELD = global.stage.context.get_settings().long_press_duration + 150;
const SHORT = 120;
const QUIET = 300;

const menu = () => named('kestrel-context-menu')!;
const panel = () => named('kestrel-panel')!;
const gust = () => named('kestrel-gust-panel')!;
const quick = () => named('kestrel-quick-settings')!;
const cue = () => named('kestrel-hold-cue');
const editing = () => named('kestrel-widgets-editing');
const offers = (label: string) => menu().visible && shown(named(label, menu()));
const tile = (title: string) => styled('kestrel-control', quick())
  .find((control): control is QuickToggle | QuickMenuToggle => (control instanceof QuickToggle || control instanceof QuickMenuToggle) && control.title === title);
const rover = () => Shell.AppSystem.get_default().lookup_app(FILE_MANAGER)!;

async function hold(point: Point, label: string, entry: string) {
  touchDown(point);
  await pause(HELD / 2);
  const held = cue();
  require(held?.visible && held.opacity > 0, `holding ${label} shows the hold cue under the finger`);
  await eventually(() => offers(entry), `holding ${label} opens its menu before the finger lifts`, HELD);
  touchUp();
  await pause(QUIET);
  require(offers(entry), `lifting the finger after holding ${label} keeps its menu open`);
  require(!cue()!.visible, 'the hold cue fades once the menu opens');
}

async function dismissByTap() {
  await tap([20, 20]);
  await eventually(() => !menu().visible, 'tapping outside a menu closes it');
  await settled();
}

async function notify(title: string) {
  await call('org.gnome.Shell', '/org/freedesktop/Notifications', 'org.freedesktop.Notifications', 'Notify',
    new GLib.Variant('(susssasa{sv}i)', ['Chatter', 0, '', title, 'Hold this', [], {
      'x-shell-sender': new GLib.Variant('s', Gio.DBus.session.get_unique_name()!),
    }, -1]), '(u)');
}

async function checkShortPress(point: Point) {
  touchDown(point);
  await pause(SHORT);
  touchUp();
  await pause(HELD);
  require(!menu().visible && !cue()!.visible, 'a quick tap on the taskbar opens no menu and leaves no cue');
}

async function checkTaskbar(settings: Gio.Settings) {
  const favorites = settings.get_strv('favorite-apps');
  const button = named('Rover', panel())!;
  await hold(centerOf(button), 'a pinned app', 'Unpin from taskbar');
  require(rover().state === Shell.AppState.STOPPED, 'holding an app does not also open it');
  await dismissByTap();

  const [x, y] = centerOf(button);
  touchDown([x, y]);
  await pause(SHORT);
  await touchMove([x, y], [x + 160, y], 10);
  await eventually(() => button.opacity < 255, 'a finger still drags a pinned app');
  require(!menu().visible, 'dragging an app opens no menu');
  touchUp();
  await eventually(() => button.opacity === 255, 'the drag ends when the finger lifts');
  settings.set_strv('favorite-apps', favorites);
  await settled();

  const [panelX, panelY] = panel().get_transformed_position();
  const middle = panelY + panel().height / 2;
  const empty = require([...Array(Math.floor(panel().width / 8)).keys()].map((step): Point => [panelX + step * 8, middle])
    .find(point => global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, ...point) === panel()), 'the taskbar has empty space to hold');
  await hold(empty, 'the taskbar', 'Taskbar settings');
  await capture('long-press-taskbar');
  await dismissByTap();
  await checkShortPress(empty);
}

async function checkDesktop() {
  const point: Point = [Main.layoutManager.primaryMonitor!.width / 2, 120];
  touchDown(point);
  await eventually(() => shown(editing()), 'holding the desktop goes straight to editing widgets', HELD * 2);
  touchUp();
  await pause(QUIET);
  require(!menu().visible, 'holding the desktop opens no menu');
  await capture('long-press-desktop');
  press(Clutter.KEY_Escape);
  await eventually(() => !editing(), 'Escape leaves editing widgets');
  await settled();
  await twoFingerTap(point);
  await eventually(() => offers('Change wallpaper'), 'tapping the desktop with two fingers opens its menu');
  await dismissByTap();
}

async function checkGust() {
  await tap(centerOf(named('Gust', panel())!));
  await eventually(() => shown(gust()), 'tapping Gust opens it');
  await settled();
  const app = styled('kestrel-app-button', gust()).find(button => button.mapped && button.name?.endsWith('.desktop'))!;
  const shellApp = Shell.AppSystem.get_default().lookup_app(app.name!.replace('kestrel-gust-item-', ''))!;
  await hold(centerOf(app), 'an app in Gust', 'Open');
  require(shown(gust()) && shellApp.state === Shell.AppState.STOPPED, 'holding an app in Gust leaves Gust open without opening the app');
  await capture('long-press-gust');
  await dismissByTap();
  if (!shown(gust())) toggleSurface('gust');
  await eventually(() => shown(gust()), 'Gust is open for searching');
  type('files');
  await eventually(() => named('Rover', gust())?.mapped && named('Rover', gust()) !== app, 'searching finds Rover');
  await settled();
  await hold(centerOf(named('Rover', gust())!), 'a search result', 'Open');
  await dismissByTap();
  dismissImmediately();
}

async function checkNotifications() {
  await notify('Hold me');
  dismissImmediately();
  toggleSurface('notifications');
  const center = named('kestrel-notifications')!;
  await eventually(() => shown(center) && named('Hold me', center)?.mapped, 'the notification center shows the notification');
  await settled();
  await hold(centerOf(named('Hold me', center)!), 'a notification', 'Open');
  await dismissByTap();
  dismissImmediately();
}

async function checkQuickSettings(settings: Gio.Settings) {
  const sensor = gjs('services/sensorProxy.js');
  try {
    settings.set_strv('quick-tiles-removed', ['screenshot', 'settings', 'lock']);
    toggleSurface('quick');
    await eventually(() => shown(quick()) && tile('Auto-rotate')?.visible, 'the rotation tile shows on a computer with an accelerometer');
    await settled();
    const dark = tile('Dark style')!;
    const checked = dark.checked;
    await hold(centerOf(dark), 'a quick setting', 'Remove');
    require(dark.checked === checked, 'holding a tile does not also toggle it');
    await dismissByTap();
    if (!shown(quick())) toggleSurface('quick');
    await eventually(() => shown(quick()), 'quick settings are open again');
    await settled();
    await tap(centerOf(dark));
    await eventually(() => dark.checked !== checked, 'tapping a tile still toggles it');
    await tap(centerOf(dark));
    await eventually(() => dark.checked === checked, 'and tapping again toggles it back');
    await settled();
    await hold(centerOf(tile('Auto-rotate')!), 'the rotation tile', 'Settings');
    await capture('long-press-quick-tile');
    await dismissByTap();
  } finally {
    dismissImmediately();
    settings.reset('quick-tiles-removed');
    await stop(sensor);
  }
}

export async function run() {
  const settings = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
  await settled();
  await checkTaskbar(settings);
  await checkDesktop();
  await checkGust();
  await checkNotifications();
  await checkQuickSettings(settings);
}
