import Gio from 'gi://Gio';
import type St from 'gi://St';

import {existing, styled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';
import {lockAndWake, unlock} from './lib/shield.js';

const {eventually} = checks('lock screen look');

const MATERIALS = ['frosted', 'fluted', 'luca', 'maris', 'niko', 'rina', 'clear'];
const FACES = ['monument', 'centered', 'stacked', 'serif', 'heavy', 'thin'];

const shell = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
const backdrop = () => styled('kestrel-lock')[0].get_first_child()!;
const time = () => existing('kestrel-lock-time') as St.Label;
const colored = ([red, green, blue]: number[]) => {
  const color = time().get_theme_node().get_foreground_color();
  return color.red === red && color.green === green && color.blue === blue;
};

async function checkMaterials() {
  for (const material of MATERIALS.slice(1)) {
    const shown = backdrop().get_children();
    shell.set_string('lock-screen-material', material);
    await eventually(() => shown.every(actor => !actor.get_parent()), `the lock screen shows its picture through ${material} glass`);
    await settled();
    await capture(`lock-material-${material}`);
  }
}

async function checkFaces() {
  for (const face of FACES) {
    shell.set_string('lock-screen-clock', face);
    await settled();
    await capture(`lock-clock-${face}`);
  }
  shell.set_string('lock-screen-clock', 'stacked');
  await eventually(() => time().text.split('\n').length === 2, 'the stacked clock puts the minutes under the hours');
  shell.set_string('lock-screen-clock-color', '#f2c48d');
  shell.set_string('lock-screen-date', 'below');
  await eventually(() => colored([0xf2, 0xc4, 0x8d]), 'a chosen clock color colors the clock');
  await settled();
  await capture('lock-clock-stacked-colored');
}

export async function run() {
  await lockAndWake();
  try {
    await checkMaterials();
    await checkFaces();
  } finally {
    for (const key of ['lock-screen-material', 'lock-screen-clock', 'lock-screen-clock-color', 'lock-screen-date']) shell.reset(key);
    await unlock();
  }
}
