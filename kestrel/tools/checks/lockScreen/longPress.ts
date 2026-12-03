import Clutter from 'gi://Clutter';
import {Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {named, shown, showsText, shownStyled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {moveTo, press, pressButton, releaseButton, type, type Point} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {pause, settled} from '../lib/wait.js';
import {touchDown, touchUp} from '../tablet/lib/touch.js';
import {lockAndWake, showPrompt, unlock} from './lib/shield.js';

const {require, eventually} = checks('holding the lock screen');
const PASSWORD = 'correct horse';
const WRONG_PASSWORD = 'That password didn’t work';
const HELD = global.stage.context.get_settings().long_press_duration + 150;

const editor = () => named('kestrel-lock-editor');
const prompt = () => named('kestrel-auth');
const promptShown = () => shown(prompt()) && prompt()!.opacity === 255;

function emptySpot(): Point {
  const {x, y, width, height} = Main.layoutManager.primaryMonitor!;
  return [x + width * 0.62, y + height * 0.22];
}

async function holdWithFinger() {
  touchDown(emptySpot());
  await pause(HELD);
  touchUp();
  await eventually(promptShown, 'holding the lock screen with a finger asks to unlock first');
  await settled();
  require(Main.screenShield.locked && !editor(), 'holding the lock screen edits nothing while it is locked');
  await capture('lock-long-press');
  press(Clutter.KEY_Escape);
  await eventually(() => !promptShown(), 'Escape puts the unlock prompt away');
}

async function holdWithMouse() {
  moveTo(emptySpot());
  pressButton();
  await pause(HELD);
  releaseButton();
  await eventually(promptShown, 'a long press with the mouse asks to unlock first');
  await settled();
  type('wrong horse');
  press(Clutter.KEY_Return);
  await eventually(() => showsText(WRONG_PASSWORD) && shownStyled('kestrel-auth-entry')?.reactive, 'a wrong password says so and asks again');
  require(Main.screenShield.locked && !editor(), 'a wrong password opens no editor');
  type(PASSWORD);
  press(Clutter.KEY_Return);
  await eventually(() => !Main.screenShield.locked, 'the password unlocks the session');
  await eventually(() => shown(editor()) && editor()!.opacity === 255, 'unlocking after holding the lock screen opens its editor');
  await capture('lock-long-press-editor');
  press(Clutter.KEY_Escape);
  await eventually(() => !editor(), 'Escape closes the editor');
}

async function unlockWithoutHolding() {
  await lockAndWake();
  await showPrompt();
  type(PASSWORD);
  press(Clutter.KEY_Return);
  await eventually(() => !Main.screenShield.locked, 'the password unlocks the session');
  await settled();
  require(!editor(), 'unlocking without holding the lock screen opens no editor');
}

export async function run() {
  try {
    await lockAndWake();
    await holdWithFinger();
    await holdWithMouse();
    await unlockWithoutHolding();
  } finally {
    if (editor()) press(Clutter.KEY_Escape);
    if (Main.screenShield.locked) await unlock();
  }
}
