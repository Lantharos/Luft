import {checks} from '../lib/check.js';
import {waitUntil} from '../lib/wait.js';
import {handover} from './lib/handover.js';

const {require} = checks('session start');

export async function run() {
  const uncovered = await waitUntil(handover, 'the session started with the glass sliding away');
  await Promise.all(uncovered.captures);
  require(uncovered.icons.includes('Weekend.txt'), 'the desktop icons are in place before the glass slides away');
  require(uncovered.widgetContent.some(text => text.length > 0), 'widgets show what they loaded before the glass slides away');
  require(uncovered.taskbarInPlace && uncovered.taskbarApps > 0, 'the taskbar and its apps are in place before the glass slides away');
}
