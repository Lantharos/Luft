import type {LuftApp} from '../../../lib/apps/luftApp.js';
import {changes} from '../../lib/apps.js';
import {scrollDown, show} from '../navigation.js';

const PREVIEW = {role: 'group', name: 'Desktop preview'};
const TASKBAR_PREVIEW = {role: 'application', name: 'Taskbar preview'};

async function open(app: LuftApp, label: string, button: Parameters<LuftApp['find']>[0]) {
  const target = await app.find(button);
  await changes(app, label, () => app.click(target));
  await app.find(TASKBAR_PREVIEW);
  return app.settle(() => true);
}

export async function checkHub(app: LuftApp) {
  (await show(app, 'appearance')).save('settings-appearance-hub');
  await open(app, 'clicking the taskbar in the preview opens the taskbar', {role: 'button', name: 'Taskbar', within: PREVIEW});
  await scrollDown(app, await show(app, 'appearance'));
  (await open(app, 'the Taskbar row on Appearance opens the taskbar', {role: 'button', name: 'Taskbar', within: {role: 'main'}, nth: 1})).save('settings-hub-taskbar');
}
