import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import {Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {exists, removeTree} from '../apps/lib/files.js';
import {checks} from '../lib/check.js';
import {hold, moveTo, release, rest} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {settled, waitUntil} from '../lib/wait.js';
import {choose, dragTo, fillDesktop, iconNamed, icons, iconShown, layer, onDesktop, settings, withDesktop} from './lib/desktop.js';

const {require, eventually} = checks('desktop icons free placement');
const FILES = {'Inbox': null, 'Notes.txt': 'Call the landlord\n', 'Ticket.pdf': '%PDF-1.4\n', 'Draft.md': '# Draft\n'};

const overlapping = () => icons().some((icon, index) => icons().slice(index + 1).some(other =>
  icon.x < other.x + other.width && other.x < icon.x + icon.width && icon.y < other.y + other.height && other.y < icon.y + icon.height));

function middleOfDesktop(): [number, number] {
  const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
  return [Math.round(area.x + area.width * 0.6), Math.round(area.y + area.height * 0.45)];
}

async function checkDraggingAnywhere() {
  const [x, y] = middleOfDesktop();
  const notes = await iconShown('Notes.txt');
  const [startX, startY] = [notes.x, notes.y];
  await dragTo(notes, [x, y]);
  const dropped = await waitUntil(() => {
    const icon = iconNamed('Notes.txt');
    return icon && (icon.x !== startX || icon.y !== startY) && icon;
  }, 'the dropped icon gets its new place');
  require(Math.abs(dropped.x + dropped.translation_x + dropped.width / 2 - x) < 24 && Math.abs(dropped.y + dropped.translation_y + dropped.height / 2 - y) < 24, 'a dropped icon is set down where it was let go, not slid back from its first place');
  const moved = await eventually(() => {
    const icon = iconNamed('Notes.txt');
    return icon && icon.translation_x === 0 && Math.abs(icon.x + icon.width / 2 - x) < 12 && Math.abs(icon.y + icon.height / 2 - y) < 12 && icon;
  }, 'an icon dragged to an empty spot stays where it was dropped');
  require(moved.x !== startX || moved.y !== startY, 'the icon left its first place');
  require(Object.values(JSON.parse(settings.get_string('places')) as Record<string, Record<string, unknown>>).some(spots => 'file:Notes.txt' in spots), 'the place is remembered for this display');

  await dragTo(await iconShown('Draft.md'), [x + 10, y + 6]);
  await eventually(() => iconNamed('Draft.md')?.translation_x === 0 && !overlapping(), 'an icon dropped onto another moves aside instead of covering it');
}

async function checkMovingTheTrash() {
  const [x, y] = middleOfDesktop();
  const [toX, toY] = [x - 320, y + 200];
  await dragTo(await iconShown('Trash'), [toX, toY]);
  await eventually(() => {
    const icon = iconNamed('Trash');
    return icon && icon.translation_x === 0 && Math.abs(icon.x + icon.width / 2 - toX) < 12 && Math.abs(icon.y + icon.height / 2 - toY) < 12;
  }, 'the trash can be dragged anywhere too');
}

async function checkFolderFromAnApp() {
  const project = GLib.build_filenamev([GLib.get_home_dir(), 'Shelved project']);
  GLib.mkdir_with_parents(project, 0o755);
  const [x, y] = middleOfDesktop();
  try {
    moveTo([x, y - 160]);
    await settled();
    (layer() as Clutter.Actor & {_delegate: {fileDrop: {drop(paths: string[]): void}}})._delegate.fileDrop.drop([project]);
    const link = onDesktop('Shelved project');
    await eventually(() => GLib.file_test(link, GLib.FileTest.IS_SYMLINK), 'a folder dropped from an app shows on the desktop as a link');
    require(GLib.file_read_link(link) === project && exists(project), 'the link points at the folder, which stays where it was');
    await iconShown('Shelved project');
    GLib.unlink(link);
  } finally {
    removeTree(project);
  }
}

async function checkDroppingIntoFolder() {
  await dragTo(await iconShown('Ticket.pdf'), await iconShown('Inbox'));
  await eventually(() => exists(onDesktop('Inbox/Ticket.pdf')) && !exists(onDesktop('Ticket.pdf')), 'dropping a file on a folder moves it into the folder');
  await eventually(() => !iconNamed('Ticket.pdf'), 'the moved file leaves the desktop');

  fillDesktop({'Copy me.txt': 'twice\n'});
  const copied = await iconShown('Copy me.txt');
  hold(Clutter.KEY_Control_L);
  await dragTo(copied, await iconShown('Inbox'));
  release(Clutter.KEY_Control_L);
  await eventually(() => exists(onDesktop('Inbox/Copy me.txt')) && exists(onDesktop('Copy me.txt')), 'holding Ctrl copies into the folder instead');
}

async function checkRemembered() {
  const before = iconNamed('Notes.txt')!;
  const [x, y] = [before.x, before.y];
  settings.set_boolean('icons', false);
  await waitUntil(() => !layer(), 'desktop icons turn off');
  settings.set_boolean('icons', true);
  const after = await iconShown('Notes.txt');
  require(after.x === x && after.y === y, 'icons come back where they were left');
}

async function checkBackToGrid() {
  const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
  await choose([area.x + area.width - 40, area.y + area.height - 40], 'Arrange icons', 'In a grid');
  await eventually(() => settings.get_string('arrangement') === 'grid', 'the desktop menu puts icons back in a grid');
  await settled();
  const snapped = new Map(icons().map(icon => [icon.accessible_name, [icon.x, icon.y]]));
  const [home] = icons().filter(icon => icon.accessible_name === 'Home');
  const pitch = home.height + 8;
  const onCell = (value: number, start: number) => Math.abs((value - start) / pitch - Math.round((value - start) / pitch)) < 0.01;
  require(icons().every(icon => onCell(icon.x, home.x) && onCell(icon.y, home.y)), 'the icons snap to the grid where they were');
  await choose([area.x + area.width - 40, area.y + area.height - 40], 'Arrange icons', 'Where you put them');
  await eventually(() => settings.get_string('arrangement') === 'free', 'and back to free placement');
  await settled();
  require(icons().every(icon => snapped.get(icon.accessible_name)?.join() === [icon.x, icon.y].join()), 'switching to free placement keeps icons where the grid had them');
}

export async function run() {
  fillDesktop(FILES);
  await withDesktop({arrangement: 'free', drives: false, network: false, places: '{}'}, async () => {
    await iconShown('Draft.md');
    await checkDraggingAnywhere();
    await checkMovingTheTrash();
    await checkFolderFromAnApp();
    await checkDroppingIntoFolder();
    await checkRemembered();
    rest();
    await settled();
    await capture('desktop-icons-free');
    await checkBackToGrid();
  });
}
