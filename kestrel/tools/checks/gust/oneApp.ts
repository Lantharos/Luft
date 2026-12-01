import GLib from 'gi://GLib';

import {checks} from '../lib/check.js';
import {capture} from '../lib/screenshots.js';
import {pause} from '../lib/wait.js';
import {closeGust, openGust, row, search} from './search/results.js';

const {require, eventually} = checks('one-app accounts');
const ALLOWED = 'org.gimp.GIMP';
const OTHER = 'org.blender.Blender';
const SEARCHED = 200;

function decide(policy: object) {
  GLib.file_set_contents(GLib.getenv('KESTREL_POLICY')!, JSON.stringify(policy));
}

async function found(text: string, key: string) {
  search('');
  search(text);
  await pause(SEARCHED);
  return !!row(key);
}

export async function run() {
  await openGust();
  try {
    decide({'one-app': {accounts: [GLib.get_user_name()], apps: [ALLOWED]}});
    await eventually(async () => !await found('blender', `app:${OTHER}.desktop`), 'Start leaves out the apps a one-app account may not open');
    require(await found('gimp', `app:${ALLOWED}.desktop`), 'and keeps the ones it may');
    require(await found('sound', 'setting:sound') && !await found('night light', 'setting:display'),
      'search finds only the Wi-Fi and sound pages of Settings');
    require(!await found('gimp', 'web'), 'search offers no web search, which would open a browser');
    await capture('gust-one-app');
    decide({});
    await eventually(async () => found('blender', `app:${OTHER}.desktop`), 'every app comes back once the account is free again');
  } finally {
    decide({});
    closeGust();
  }
}
