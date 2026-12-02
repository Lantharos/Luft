import Gio from 'gi://Gio';
import St from 'gi://St';
import {Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {checks} from '../lib/check.js';
import {captureRenderedFrames} from '../lib/screenshots.js';
import {pause} from '../lib/wait.js';
import {lockAndWake} from './lib/shield.js';

const {eventually} = checks('glass sliding off the lock screen');

const SLOWER = 20;

const shell = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});

export async function run() {
  shell.set_string('lock-screen-material', 'luca');
  shell.set_string('lock-screen-transition', 'slide');
  await lockAndWake();
  St.Settings.get().slow_down_factor = SLOWER;
  try {
    Main.screenShield.deactivate(true);
    await captureRenderedFrames('lock-slide-start', () => pause(500));
    await captureRenderedFrames('lock-slide-middle', () => pause(100));
    await eventually(() => !Main.screenShield.active, 'the glass slides away and the session unlocks', 15000);
  } finally {
    St.Settings.get().slow_down_factor = 1;
    for (const key of ['lock-screen-material', 'lock-screen-transition']) shell.reset(key);
  }
}
