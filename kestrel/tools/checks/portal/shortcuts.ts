import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import type Meta from 'gi://Meta';
import St from 'gi://St';

import {firstStyled, labelled, ofType, shown, styled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {subscribe} from '../lib/dbus.js';
import {click, hold, press, release} from '../lib/input/input.js';
import {gjs, outputLines, stop, waitForWindow} from '../lib/processes.js';
import {call, PORTAL_PATH, portalDialog, sessionHandle} from '../lib/access/portal.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';

const {require, eventually} = checks('shortcut');
const SHORTCUTS = 'GlobalShortcuts';
const REQUEST = '/org/freedesktop/portal/desktop/request/kestrel/shortcuts';
const SUCCESS = 0;
const CANCELLED = 1;
const GAME = 'Kestrel shortcuts: a game that holds the keyboard';

type Shortcut = [string, {trigger_description?: string}];
type Bound = [number, {shortcuts: Shortcut[]}];
type Signal = [string, string, string | Shortcut[], ...unknown[]];

const dialog = () => ofType(portalDialog(), St.Widget);
const shortcutsDialog = () => ofType(firstStyled('kestrel-shortcuts-dialog'), St.Widget);

function triggers([response, results]: Bound) {
  if (response !== SUCCESS) throw new Error(`The shortcuts request ended with ${response}`);
  return Object.fromEntries(results.shortcuts.map(([id, options]) => [id, options.trigger_description ?? null]));
}

async function session(appId: string) {
  const handle = sessionHandle();
  await call(SHORTCUTS, 'CreateSession', new GLib.Variant('(oosa{sv})', [REQUEST, handle, appId, {}]), '(ua{sv})');
  return handle;
}

async function request(handle: string, requested: [string, string, string][]) {
  const reply = await call(SHORTCUTS, 'BindShortcuts', new GLib.Variant('(ooa(sa{sv})sa{sv})', [REQUEST, handle, requested.map(([id, description, trigger]): [string, Record<string, GLib.Variant>] =>
    [id, {description: new GLib.Variant('s', description), preferred_trigger: new GLib.Variant('s', trigger)}]), '', {}]), '(ua{sv})');
  return reply.recursiveUnpack<Bound>();
}

async function bind(handle: string, requested: [string, string, string][]) {
  return triggers(await request(handle, requested));
}

async function answer<T>(reply: Promise<T>, button: string, listed: string[]) {
  await eventually(() => portalDialog(), 'binding new shortcuts asks first');
  await settled();
  require(listed.every(text => labelled(text, dialog())), 'the request lists each new shortcut');
  click(ofType(labelled(button, dialog()), Clutter.Actor));
  return reply;
}

async function checkBinding() {
  const steam = await session('steam');
  const [declined] = await answer(request(steam, [['overlay', 'Show the overlay', 'CTRL+ALT+o']]), 'Don’t allow', ['Show the overlay', 'Ctrl+Alt+O']);
  require(declined === CANCELLED, 'apps get no shortcuts when the request is turned down');
  await call('Session', 'Close', null, null, steam);

  const discord = await session('discord');
  const voice = triggers(await answer(request(discord, [
    ['mute', 'Toggle mute', 'CTRL+ALT+m'],
    ['deafen', 'Toggle deafen', 'LOGO+v'],
    ['talk', 'Push to talk', 'a'],
    ['board', 'Play a sound', 'F9'],
    ['copy', 'Copy the call link', 'CTRL+c'],
    ['next', 'Next channel', 'ALT+Down'],
  ]), 'Allow', ['Toggle mute', 'Ctrl+Alt+M']));
  require(voice.mute === 'Ctrl+Alt+M', 'free preferred shortcuts are given once allowed');
  require(voice.deafen === null, 'shortcuts the shell already uses are left unassigned');
  require(voice.talk === null, 'shortcuts that would swallow typing are left unassigned');
  require(voice.board === 'F9', 'a function key can stand alone');
  require(voice.copy === null && voice.next === null, 'shortcuts apps use for editing and moving around are left unassigned');
  const obs = await session('com.obsproject.Studio');
  require((await bind(obs, [['mute', 'Mute desktop audio', 'CTRL+ALT+m']])).mute === null, 'apps cannot take shortcuts another app holds');
  const discordAgain = await session('discord');
  require((await bind(discordAgain, [['mute', 'Toggle mute', 'CTRL+ALT+x']])).mute === 'Ctrl+Alt+M', 'apps keep what they were given before without asking again');
  return {discord, obs, discordAgain};
}

async function checkTrigger(signals: Signal[], discordHandles: string[]) {
  const reached = (name: string) => signals.some(([signal, handle, id]) => signal === name && id === 'mute' && discordHandles.includes(handle));
  hold(Clutter.KEY_Control_L, Clutter.KEY_Alt_L, Clutter.KEY_m);
  await eventually(() => reached('Activated'), 'pressing a shortcut reaches the app');
  release(Clutter.KEY_Control_L, Clutter.KEY_Alt_L, Clutter.KEY_m);
  await eventually(() => reached('Deactivated'), 'releasing it reaches the app too');
}

async function checkGame(signals: Signal[], discordHandles: string[]) {
  const reached = () => signals.some(([signal, handle, id]) => signal === 'Activated' && id === 'board' && discordHandles.includes(handle));
  const game = gjs('clients/x11/x11Game.js', [GAME], {flags: Gio.SubprocessFlags.STDOUT_PIPE});
  const lines = outputLines(game);
  try {
    const window = await waitForWindow(GAME, 'a full-screen X11 game opens');
    await eventually(() => window.is_fullscreen() && window.has_focus(), 'the game has focus');
    (window as Meta.Window & {xwayland_may_grab_keyboard: boolean}).xwayland_may_grab_keyboard = true;
    press(Clutter.KEY_Return);
    await eventually(() => lines.includes('grabbed'), 'the game takes hold of the keyboard');
    press(Clutter.KEY_F9);
    await eventually(reached, 'a shortcut the person allowed reaches its app over the game');
  } finally {
    await stop(game);
  }
}

async function checkHandover(signals: Signal[], sessions: Record<string, string>) {
  const pressed = (handle: string, id: string) => signals.some(([signal, from, shortcut]) => signal === 'Activated' && from === handle && shortcut === id);
  for (const name of ['discord', 'discordAgain']) {
    await call('Session', 'Close', null, null, sessions[name]);
    delete sessions[name];
  }
  const freed = triggers(await answer(request(sessions.obs, [['mute', 'Mute desktop audio', 'CTRL+ALT+m']]), 'Allow', ['Mute desktop audio']));
  require(freed.mute === 'Ctrl+Alt+M', 'a shortcut another app held is offered again once that app has closed');

  sessions.kadar = await session('al.kaleid.Kadar.dev');
  const clip = triggers(await answer(request(sessions.kadar, [['save-clip', 'Save a clip', 'F9']]), 'Allow', ['Save a clip']));
  require(clip['save-clip'] === 'F9', 'an app that has closed holds none of its shortcuts');
  sessions.discord = await session('discord');
  await bind(sessions.discord, [['board', 'Play a sound', 'F9']]);
  press(Clutter.KEY_F9);
  await eventually(() => pressed(sessions.kadar, 'save-clip'), 'the app that took a free shortcut keeps it while it runs');
  require(!pressed(sessions.discord, 'board'), 'two apps never hold the same shortcut');
  await call('Session', 'Close', null, null, sessions.kadar);
  delete sessions.kadar;
  press(Clutter.KEY_F9);
  await eventually(() => pressed(sessions.discord, 'board'), 'an app gets its shortcut back once the other app closes');

  const settings = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
  const stored = JSON.parse(settings.get_string('global-shortcuts')) as Record<string, Record<string, {description: string; shortcuts: string[]; chosen?: boolean}>>;
  stored['com.obsproject.Studio'].mute = {description: 'Mute desktop audio', shortcuts: [], chosen: true};
  settings.set_string('global-shortcuts', JSON.stringify(stored));
  require((await bind(sessions.obs, [['mute', 'Mute desktop audio', 'CTRL+ALT+m']])).mute === null, 'a shortcut the person cleared stays cleared');
}

async function checkDialog(signals: Signal[], {discord, discordAgain}: {discord: string; discordAgain: string}) {
  await call(SHORTCUTS, 'ConfigureShortcuts', new GLib.Variant('(osa{sv})', [discordAgain, '', {}]), null);
  const keys = () => styled('kestrel-shortcut-key', shortcutsDialog());
  await eventually(() => keys().length === 6 && keys().every(shown), 'the shortcut dialog opens');
  await settled();
  const [mute, deafen] = keys().map(key => ofType(key, St.Button));
  require(mute.label === 'Ctrl+Alt+M' && deafen.label === 'Not set', 'the shortcut dialog lists every shortcut');
  click(deafen);
  await eventually(() => deafen.label === 'Press keys', 'choosing a shortcut starts recording it');
  press(Clutter.KEY_Super_L, Clutter.KEY_v);
  await eventually(() => deafen.label === 'Super+V is taken', 'the dialog refuses shortcuts the shell uses');
  press(Clutter.KEY_Control_L, Clutter.KEY_c);
  await eventually(() => deafen.label === 'Ctrl+C can’t be used', 'the dialog refuses shortcuts apps need for editing');
  press(Clutter.KEY_Control_L, Clutter.KEY_Shift_L, Clutter.KEY_d);
  await eventually(() => deafen.label === 'Ctrl+Shift+D', 'the dialog records a new shortcut');
  await capture('shortcuts');
  click(ofType(labelled('Save', shortcutsDialog()), Clutter.Actor));
  const changed = () => signals.find(([signal, handle]) => signal === 'ShortcutsChanged' && handle === discord)?.[2];
  await eventually(() => {
    const shortcuts = changed();
    return Array.isArray(shortcuts) && shortcuts.find(([id]) => id === 'deafen')?.[1].trigger_description === 'Ctrl+Shift+D';
  }, 'saved shortcuts are handed back to the app');
}

export async function run() {
  const settings = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
  settings.reset('global-shortcuts');
  const sessions = await checkBinding();
  const signals: Signal[] = [];
  const unsubscribe = subscribe<[string, string | Shortcut[], ...unknown[]]>({iface: `org.freedesktop.impl.portal.${SHORTCUTS}`, path: PORTAL_PATH},
    (signal, parameters) => signals.push([signal, ...parameters]));
  try {
    await checkTrigger(signals, [sessions.discord, sessions.discordAgain]);
    await checkGame(signals, [sessions.discord, sessions.discordAgain]);
    await checkDialog(signals, sessions);
    await checkHandover(signals, sessions);
  } finally {
    unsubscribe();
    for (const handle of Object.values(sessions)) await call('Session', 'Close', null, null, handle);
    settings.reset('global-shortcuts');
  }
}
