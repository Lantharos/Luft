import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {dismissImmediately, Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {activateInAppRuntime} from '../checks/lib/apps/luftApp.js';
import {ownName} from '../checks/lib/dbus.js';
import {rest} from '../checks/lib/input/input.js';
import {clearNotifications} from '../checks/lib/notifications.js';
import {stopAll} from '../checks/lib/processes.js';
import {settled} from '../checks/lib/wait.js';
import {rememberSessionStart, requireSessionAsAtStart} from './leftovers.js';
import {endSession, runGroup} from './runner.js';
import '../checks/lockScreen/lib/handover.js';

const FILE_MANAGER = 'com.lantharos.rover.desktop';

const QUEUED = /^\d+(?:~(worker-\d+))?-(.+)$/;

function claim() {
  const worker = GLib.getenv('KESTREL_CAPTURE_WORKER')!;
  const queue = Gio.File.new_for_path(GLib.getenv('KESTREL_CAPTURE_QUEUE')!);
  const claimed = Gio.File.new_for_path(GLib.getenv('KESTREL_CAPTURE_CLAIMED')!);
  const names = [...queue.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null)].map(info => info.get_name()).sort();
  for (const name of names) {
    const [, addressee, group] = QUEUED.exec(name)!;
    if (addressee && addressee !== worker) continue;
    try {
      queue.get_child(name).move(claimed.get_child(`${name}@${worker}`), Gio.FileCopyFlags.NO_FALLBACK_FOR_MOVE | Gio.FileCopyFlags.OVERWRITE, null, null);
      return group;
    } catch {
      continue;
    }
  }
  return null;
}

function pinFileManager() {
  const settings = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
  if (!settings.get_strv('favorite-apps').includes(FILE_MANAGER))
    settings.set_strv('favorite-apps', [FILE_MANAGER, ...settings.get_strv('favorite-apps')]);
}

async function reset() {
  dismissImmediately();
  clearNotifications();
  await stopAll();
  global.workspace_manager.get_workspace_by_index(0)!.activate(global.get_current_time());
  rest();
  await settled();
  if (Main.screenShield.locked) throw new Error('The group left the screen locked');
  if (Main.modalCount > 0) throw new Error('The group left a dialog open');
  requireSessionAsAtStart();
}

export async function run() {
  if (!await ownName(Gio.DBus.session, 'com.lantharos.Roof.Session'))
    throw new Error('Could not register the session dialog');
  pinFileManager();
  await activateInAppRuntime();
  await settled();
  rememberSessionStart();
  try {
    for (let group = claim(); group; group = claim()) {
      if (!await runGroup(group, reset)) throw new Error(`${group} failed, ending this session`);
    }
  } finally {
    await endSession();
  }
}
