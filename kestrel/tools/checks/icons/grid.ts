import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import {Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {exists} from '../apps/lib/files.js';
import {checks} from '../lib/check.js';
import {click, hold, moveTo, press, pressButton, release, releaseButton, rest, rightClick, type} from '../lib/input/input.js';
import {waitForWindow, windows} from '../lib/processes.js';
import {capture} from '../lib/screenshots.js';
import {pause, settled} from '../lib/wait.js';
import {choose, dragTo, fillDesktop, iconNamed, icons, iconShown, layer, names, onDesktop, picture, selected, settings, withDesktop} from './lib/desktop.js';

const {require, eventually} = checks('desktop icons grid');
const LONG = 'Tickets and bookings for the summer holidays.pdf';
const FILES = {'Projects': null, [LONG]: '%PDF-1.4\n', 'Itinerary.txt': 'Train at 9:40\n', 'Budget.csv': 'rent,900\n', 'Packing.md': '- charger\n'};

function checkGrid() {
  const shown = names();
  require(shown[0] === 'Home' && shown.at(-1) === 'Trash', 'the home folder leads the grid and the trash ends it');
  require(shown.indexOf('Projects') < shown.indexOf('Budget.csv') && shown.indexOf('Photos') < shown.indexOf('Budget.csv'), 'folders come before files');
  const [first, second] = icons().sort((a, b) => a.x - b.x || a.y - b.y);
  const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
  require(first.x - area.x < 140 && first.y - area.y < 140, 'the grid starts in the top corner of the work area');
  require(second.x === first.x && second.y > first.y, 'the grid fills columns from the top');
}

async function checkSorting() {
  await pause(1100);
  fillDesktop({'Latest.txt': 'new\n'});
  await iconShown('Latest.txt');
  settings.set_string('sort', 'modified');
  await eventually(() => {
    const files = names().filter(name => name.includes('.'));
    return files[0] === 'Latest.txt';
  }, 'sorting by date puts the newest file first');
  settings.set_string('sort', 'name');
  await eventually(() => names().filter(name => name.includes('.')).join() === `Budget.csv,Itinerary.txt,Latest.txt,Packing.md,Sunset.png,${LONG}`, 'sorting by name puts the files back in order');
}

async function checkMovingTheTrash() {
  const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
  const home = iconNamed('Home')!;
  const [toX, toY] = [Math.round(area.x + area.width * 0.55), Math.round(area.y + area.height * 0.5)];
  await dragTo(await iconShown('Trash'), [toX, toY]);
  await eventually(() => {
    const trash = iconNamed('Trash');
    if (!trash || trash.translation_x !== 0) return false;
    const pitch = home.height + 8;
    const onCell = (value: number, start: number) => Math.abs((value - start) / pitch - Math.round((value - start) / pitch)) < 0.01;
    return Math.abs(trash.x + trash.width / 2 - toX) < pitch && Math.abs(trash.y + trash.height / 2 - toY) < pitch && onCell(trash.x, home.x) && onCell(trash.y, home.y);
  }, 'the trash can be dragged to another cell of the grid');
}

async function checkSelecting() {
  click(await iconShown('Budget.csv'));
  await eventually(() => selected().join() === 'Budget.csv', 'clicking an icon selects it');
  hold(Clutter.KEY_Control_L);
  click(await iconShown('Packing.md'));
  release(Clutter.KEY_Control_L);
  await eventually(() => selected().join() === 'Budget.csv,Packing.md', 'Ctrl+click adds an icon to the selection');
  const from = iconNamed('Projects')!;
  const to = iconNamed('Itinerary.txt')!;
  const [startX, startY] = [from.x + 3 * from.width, from.y + 4];
  const [endX, endY] = [to.x + 10, to.y + to.height - 10];
  moveTo([startX, startY]);
  pressButton();
  for (let step = 1; step <= 10; step++) {
    moveTo([startX + (endX - startX) * step / 10, startY + (endY - startY) * step / 10]);
    await pause(20);
  }
  await capture('desktop-icons-band');
  releaseButton();
  await eventually(() => selected().includes('Projects') && selected().includes('Itinerary.txt'), 'dragging across the desktop selects the icons it covers');
  click(await iconShown('Projects'));
  press(Clutter.KEY_Down);
  await eventually(() => selected().length === 1 && selected()[0] !== 'Projects', 'arrow keys move the selection');
}

async function checkRenaming() {
  click(await iconShown('Itinerary.txt'));
  press(Clutter.KEY_F2);
  await settled();
  type('Trip');
  press(Clutter.KEY_Return);
  await eventually(() => exists(onDesktop('Trip.txt')) && !exists(onDesktop('Itinerary.txt')), 'F2 renames a file, keeping its extension');
  await iconShown('Trip.txt');
  await choose(await iconShown('Trip.txt'), 'Rename');
  type('Journey');
  press(Clutter.KEY_Return);
  await eventually(() => exists(onDesktop('Journey.txt')), 'the menu renames a file too');
}

async function checkNewFolder() {
  const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
  await choose([area.x + area.width - 40, area.y + area.height - 40], 'New folder');
  await eventually(() => exists(onDesktop('New folder')), 'the desktop menu makes a new folder');
  await settled();
  type('Receipts');
  press(Clutter.KEY_Return);
  await eventually(() => exists(onDesktop('Receipts')) && !exists(onDesktop('New folder')), 'a new folder is named right away');
}

async function checkMenus() {
  rightClick(await iconShown('Journey.txt'));
  await settled();
  await capture('desktop-icons-menu');
  press(Clutter.KEY_Escape);
  await settled();
  await choose(await iconShown('Packing.md'), 'Move to trash');
  await eventually(() => !exists(onDesktop('Packing.md')) && !iconNamed('Packing.md'), 'moving an icon to the trash takes it off the desktop');
  rest();
  await capture('desktop-icons-trash-full');
}

async function checkOpening() {
  const before = windows().length;
  click(await iconShown('Projects'));
  await pause(80);
  click(iconNamed('Projects')!);
  const window = await waitForWindow(found => found.get_wm_class() === 'com.lantharos.rover' || found.get_gtk_application_id() === 'com.lantharos.rover', 'double-clicking a folder opens it in Rover', 20000);
  require(windows().length > before, 'the folder opens in a window of its own');
  window.delete(global.get_current_time());
  await eventually(() => !windows().includes(window), 'Rover closes');
}

export async function run() {
  fillDesktop({...FILES, 'Photos': null});
  Gio.File.new_for_path(onDesktop('Photos')).set_attribute_string('xattr::luft.look', 'image:teal', Gio.FileQueryInfoFlags.NONE, null);
  picture(onDesktop('Sunset.png'));
  await withDesktop({arrangement: 'grid', sort: 'name', drives: false, network: false}, async () => {
    await iconShown('Sunset.png');
    await iconShown('Trash');
    checkGrid();
    await checkSorting();
    await checkMovingTheTrash();
    rest();
    await settled();
    await capture('desktop-icons-grid');
    for (const size of ['small', 'large']) {
      settings.set_string('size', size);
      await settled();
      await capture(`desktop-icons-${size}`);
    }
    settings.set_string('size', 'medium');
    await settled();
    await checkSelecting();
    await checkRenaming();
    await checkNewFolder();
    await checkMenus();
    await checkOpening();
  });
  require(!layer(), 'with icons off the desktop keeps no icon layer');
}
