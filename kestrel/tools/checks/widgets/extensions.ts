import Gio from 'gi://Gio';

import {descendants, showsText} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {click} from '../lib/input/input.js';
import {fixture, gjs, stop} from '../lib/processes.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';
import {installBuilt, listed, request} from '../extensions/lib/extensions.js';
import {type Placing, shownWidgets, withWidgets} from './lib/widgets.js';

const {require, eventually} = checks('extension widgets');
const NOW_PLAYING = 'com.lantharos.NowPlaying';
const FOCUS = 'com.lantharos.Focus';
const SOUNDSCAPES = 'com.lantharos.Soundscapes';
const REMINDERS = 'com.lantharos.Reminders';
const EXTENSIONS = [NOW_PLAYING, FOCUS, SOUNDSCAPES, REMINDERS];
const kestrel = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});

const DESK: Placing[] = [
  {kind: `${NOW_PLAYING}/now-playing`, size: 'large', column: 3, row: 0},
  {kind: `${FOCUS}/focus`, size: 'wide', column: 5, row: 0},
  {kind: `${SOUNDSCAPES}/soundscapes`, size: 'small', column: 5, row: 1},
  {kind: `${REMINDERS}/reminders`, size: 'tall', column: 6, row: 1},
  {kind: `${NOW_PLAYING}/now-playing`, size: 'wide', column: 3, row: 2},
];

const widgetNamed = (name: string) => shownWidgets().find(widget => widget.accessible_name === name);
const buttonIn = (name: string, label: string) => descendants(widgetNamed(name)!).find(actor => actor.accessible_name === label);

export async function run() {
  for (const id of EXTENSIONS) await installBuilt(id);
  for (const id of EXTENSIONS)
    await eventually(async () => (await listed(id))?.state === 'running', `${id} runs once installed`);
  const music = gjs('clients/apps/musicPlayer.js', ['KestrelCheckMusic', 'Tunes', 'Golden hour over Prishtina', 'Ocean Glass', fixture('media', 'cover.png')]);
  try {
    await withWidgets(DESK, async () => {
      await eventually(() => showsText('Golden hour over Prishtina', widgetNamed('Now playing')!), 'the Now Playing widget shows the track');
      click(buttonIn('Focus', 'Start')!);
      await eventually(() => buttonIn('Focus', 'Pause'), 'Start in the Focus widget starts a session');
      await settled();
      await capture('widgets-extensions');
      require(!!buttonIn('Focus', 'End'), 'a running session can be ended from the widget');
      click(buttonIn('Focus', 'End')!);
      await eventually(() => buttonIn('Focus', 'Start'), 'End in the widget ends the session');
    });
  } finally {
    await stop(music);
    for (const id of EXTENSIONS) await request('Remove', id);
    for (const key of ['extension-settings', 'taskbar-arrangement']) kestrel.reset(key);
  }
}
