import Clutter from 'gi://Clutter';
import {switchWorkspace, Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {openBoardWindow} from '../board/lib/board.js';
import {descendants} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {hold} from '../lib/frameClock.js';
import {stop, waitForWindow} from '../lib/processes.js';
import {capture} from '../lib/screenshots.js';
import {settled, waitUntil} from '../lib/wait.js';
import {DESK, layer, withWidgets} from './lib/widgets.js';

const {require} = checks('widgets across workspaces');
const manager = global.workspace_manager;
const FRAME_MS = 16;

async function settledOn(index: number, label: string) {
  await waitUntil(() => !Main.wm.workspaceAnimation.currentSwitch && manager.get_active_workspace_index() === index, label, 4000);
  await settled();
}

export async function run() {
  const clients = ['Here', 'Elsewhere'].map(title => openBoardWindow(title, 520, 360));
  await waitForWindow(found => found.get_title()?.startsWith('Here'), 'a window opens');
  const window = await waitForWindow(found => found.get_title()?.startsWith('Elsewhere'), 'a window opens on the second workspace');
  window.change_workspace_by_index(1, false);
  await settled();
  const forced = global.force_animations;
  global.force_animations = true;
  try {
    await withWidgets(DESK, async () => {
      switchWorkspace(1);
      const animation = Main.wm.workspaceAnimation;
      const slides = hold(animation.currentSwitch!.monitors.map(group => group.get_transition('progress')!));
      slides.step(Math.round(slides.duration / FRAME_MS / 2));
      const clones = descendants(global.stage).filter(actor => actor instanceof Clutter.Clone && actor.source === layer() && actor.mapped);
      require(clones.length >= 2, 'both workspaces carry the widgets while they slide');
      await capture('widgets-workspace-switch');
      slides.release();
      await settledOn(1, 'the switch ends on the second workspace');
      require(layer()!.mapped, 'the second workspace shows the widgets too');
      switchWorkspace(0);
      await settledOn(0, 'the first workspace comes back');
    });
  } finally {
    global.force_animations = forced;
    for (const client of clients) await stop(client);
  }
}
