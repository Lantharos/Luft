import GLib from 'gi://GLib';
import type Meta from 'gi://Meta';
import {Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {withApp} from '../apps/lib/apps.js';
import {exists, removeTree} from '../apps/lib/files.js';
import {checks} from '../lib/check.js';
import {gjs, stop, waitForWindow} from '../lib/processes.js';
import {capture} from '../lib/screenshots.js';
import {DRAG, fillDesktop, iconNamed, iconShown, onDesktop, withDesktop} from './lib/desktop.js';
import {drag} from '../lib/input/input.js';
import {settled} from '../lib/wait.js';

const {require, eventually} = checks('desktop icons dragged to apps');
const RECEIVER = 'Kestrel file receiver';
const FOLDER = GLib.build_filenamev([GLib.get_home_dir(), 'Desktop drop check']);
const HOLD = {...DRAG, hover: 600};

function middleOf(window: Meta.Window): [number, number] {
  const {x, y, width, height} = window.get_frame_rect();
  return [x + width / 2, y + height / 2];
}

function placeRight(window: Meta.Window) {
  const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
  window.move_resize_frame(true, area.x + area.width / 2, area.y + 60, area.width / 2 - 40, area.height - 120);
}

async function checkWaylandClient() {
  const receiver = gjs('clients/windows/fileReceiver.js');
  try {
    const window = await waitForWindow(found => !!found.get_title()?.startsWith(RECEIVER), 'the file receiver opens');
    placeRight(window);
    await settled();
    await drag(await iconShown('Report.txt'), middleOf(window), HOLD);
    const title = await eventually(() => {
      const text = window.get_title() ?? '';
      return text.includes('"how":"drop"') && text;
    }, 'a Wayland app takes a file dragged from the desktop', 10000);
    require(title.includes(onDesktop('Report.txt')) && title.includes('Quarterly'), 'the app reads the dragged file');
    require(title.includes('text/uri-list'), 'the drag offers a URI list');
    require(exists(onDesktop('Report.txt')), 'the file stays on the desktop when an app only reads it');
  } finally {
    await stop(receiver);
  }
}

async function checkRover() {
  GLib.mkdir_with_parents(FOLDER, 0o755);
  await withApp('rover', [FOLDER], async app => {
    placeRight(app.window);
    await settled();
    await drag(await iconShown('Plans.txt'), middleOf(app.window), HOLD);
    await eventually(() => exists(GLib.build_filenamev([FOLDER, 'Plans.txt'])), 'Rover takes a file dragged from the desktop into its folder', 10000);
    await capture('desktop-icons-drag-rover');
  });
}

async function checkCancel() {
  const before = iconNamed('Report.txt')!;
  const [x, y] = [before.x, before.y];
  await drag(before, [Main.layoutManager.primaryMonitor!.width - 5, 5], {...DRAG, hover: 100});
  await eventually(() => {
    const icon = iconNamed('Report.txt');
    return icon && icon.opacity === 255 && icon.x === x && icon.y === y;
  }, 'an icon dropped back on the grid stays in its place');
}

export async function run() {
  fillDesktop({'Report.txt': 'Quarterly\n', 'Plans.txt': 'Trip in May\n'});
  try {
    await withDesktop({arrangement: 'grid', drives: false, network: false}, async () => {
      await checkWaylandClient();
      await checkRover();
      await checkCancel();
    });
  } finally {
    removeTree(FOLDER);
  }
}
