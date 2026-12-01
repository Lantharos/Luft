import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import St from 'gi://St';
import {Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {descendants, named, shown, showsText} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {call} from '../lib/dbus.js';
import {chord, click, press} from '../lib/input/input.js';
import {windows} from '../lib/processes.js';
import {capture} from '../lib/screenshots.js';
import {pause} from '../lib/wait.js';
import {plugInTouchscreen, tap, touchDown, touchUp} from '../tablet/lib/touch.js';

const {require, eventually} = checks('kiosk');
const CHECKS = 'com.lantharos.KestrelChecks';
const TITLE = 'This computer is managed';
const IDLE = 2000;
const SETTLE = 600;
const HOLD = 5000;
const CORNER: [number, number] = [6, 6];

const signage = () => windows().find(window => window.get_title()?.startsWith('Signage')) ?? null;
const fullscreen = () => {
  const window = signage();
  return window?.is_fullscreen() && global.display.focus_window === window ? window : null;
};
const button = (label: string) => descendants(global.stage)
  .find((actor): actor is St.Button => actor instanceof St.Button && actor.label === label && shown(actor)) ?? null;

async function asked(): Promise<string[]> {
  const reply = await call(CHECKS, '/com/lantharos/KestrelChecks', `${CHECKS}.Calls`, 'Take', null, '(as)', {connection: Gio.DBus.system});
  return reply.deepUnpack()[0].filter(name => name.startsWith('Kiosk1.'));
}

async function staysPut(window: Meta.Window, label: string) {
  await pause(SETTLE);
  require(signage() === window && fullscreen() === window, label);
}

async function shortcutsDoNothing(window: Meta.Window) {
  press(Clutter.KEY_Super_L);
  await staysPut(window, 'Super opens nothing over the kiosk');
  require(!named('kestrel-gust-panel') && !named('kestrel-panel'), 'the kiosk has no Start and no taskbar');
  await chord(Clutter.KEY_Alt_L, Clutter.KEY_Tab);
  await staysPut(window, 'Alt+Tab switches nothing');
  await chord(Clutter.KEY_Alt_L, Clutter.KEY_F4);
  await staysPut(window, 'Alt+F4 doesn\'t close the kiosk app');
  await chord(Clutter.KEY_Super_L, Clutter.KEY_Tab);
  await staysPut(window, 'Super+Tab opens no task view');
  press(Clutter.KEY_Print);
  await staysPut(window, 'Print takes no screenshot');
  await chord(Clutter.KEY_Control_L, Clutter.KEY_Alt_L, Clutter.KEY_Delete);
  await staysPut(window, 'Ctrl+Alt+Delete offers no way out');
  let switched = false;
  Meta.keybindings_set_custom_handler('switch-to-session-3', () => (switched = true));
  await chord(Clutter.KEY_Control_L, Clutter.KEY_Alt_L, Clutter.KEY_F3);
  await staysPut(window, 'Ctrl+Alt+F3 keeps the kiosk');
  require(!switched, 'and switches to no text console');
  require(!Main.messageTray && !Main.screenshotUI && !Main.ctrlAltTabManager && !Main.osdWindowManager,
    'the kiosk has no notifications, screenshot tool, switcher or on-screen displays');
}

async function relaunched(window: Meta.Window) {
  window.kill();
  const next = await eventually(() => fullscreen() !== window && fullscreen(), 'the kiosk app opens again by itself after it quits');
  return next;
}

async function escape(choice: string) {
  await chord(Clutter.KEY_Control_L, Clutter.KEY_Alt_L, Clutter.KEY_Shift_L, Clutter.KEY_Delete);
  await eventually(() => showsText(TITLE) && button(choice), 'the hidden combination asks for an administrator, then offers the way out');
  click(button(choice)!);
  await eventually(() => !showsText(TITLE), `${choice} closes the choices`);
}

async function escapes() {
  await asked();
  await chord(Clutter.KEY_Control_L, Clutter.KEY_Alt_L, Clutter.KEY_Shift_L, Clutter.KEY_Delete);
  await eventually(() => showsText(TITLE), 'Ctrl+Alt+Shift+Delete opens the administrator\'s choices');
  require((await asked()).includes('Kiosk1.Authorize'), 'only after asking for an administrator');
  require(['Start over', 'Settings', 'Leave kiosk', 'Cancel'].every(button), 'the choices are starting over, Settings and leaving the kiosk');
  await capture('kiosk-escape');
  await cancel();
  await escape('Leave kiosk');
  require((await asked()).includes('Kiosk1.Leave'), 'leaving asks the kiosk service to end the kiosk');
  await escape('Start over');
  require((await asked()).includes('Kiosk1.Restart'), 'starting over asks the kiosk service to start the kiosk over');
}

async function cancel() {
  click(button('Cancel')!);
  await eventually(() => !showsText(TITLE), 'Cancel goes back to the kiosk');
}

async function cornerHold(window: Meta.Window) {
  await asked();
  const middle: [number, number] = [global.screen_width / 2, global.screen_height / 2];
  await tap(middle);
  await eventually(() => window.get_title() === 'Signage, touched 1', 'a tap reaches the kiosk app');
  await tap(CORNER);
  await eventually(() => window.get_title() === 'Signage, touched 2', 'so does a tap in the corner');
  await pause(SETTLE);
  require(!showsText(TITLE) && !(await asked()).includes('Kiosk1.Authorize'), 'and asks for no administrator');
  touchDown(middle);
  await pause(HOLD + SETTLE);
  touchUp();
  require(!showsText(TITLE) && !(await asked()).includes('Kiosk1.Authorize'), 'holding a finger away from the corner asks for nothing');
  touchDown(CORNER);
  await eventually(() => showsText(TITLE) && button('Leave kiosk'), 'holding a finger still in the corner asks for an administrator, then offers the way out', HOLD + 3000);
  touchUp();
  require((await asked()).includes('Kiosk1.Authorize'), 'only after asking for an administrator');
  await capture('kiosk-corner-hold');
  await cancel();
}

async function administratorsKey() {
  await asked();
  await call(CHECKS, '/com/lantharos/KestrelChecks/Kiosk', `${CHECKS}.Kiosk`, 'AdministratorArrives', null, null, {connection: Gio.DBus.system});
  await eventually(() => showsText(TITLE) && button('Leave kiosk'), 'an administrator\'s security key or smart card asks for them, then offers the way out');
  require((await asked()).includes('Kiosk1.Authorize'), 'through the same administrator prompt');
  await cancel();
}

async function startsOverWhenIdle() {
  await asked();
  press(Clutter.KEY_space);
  await pause(IDLE + SETTLE);
  require((await asked()).includes('Kiosk1.Restart'), 'the kiosk starts over once nobody touched it for a while');
}

export async function checkKiosk() {
  require(Main.sessionMode.isKiosk, 'the kiosk account signs in to the kiosk session');
  plugInTouchscreen();
  const window = await eventually(fullscreen, 'the kiosk app opens full screen with the keyboard');
  await capture('kiosk');
  await shortcutsDoNothing(window);
  await relaunched(window);
  await escapes();
  await cornerHold(await eventually(fullscreen, 'the kiosk app is back full screen'));
  await administratorsKey();
  await startsOverWhenIdle();
}
