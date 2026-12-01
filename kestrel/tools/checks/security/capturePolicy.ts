import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {showsText} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {call} from '../lib/dbus.js';
import {failureOf} from '../lib/errors.js';
import {pause} from '../lib/wait.js';

const {require, eventually} = checks('screen capture policy');
const SCREENSHOTS_OFF = 'Your organization turned off screenshots';
type Mode = Parameters<typeof Main.screenshotUI.open>[0];
const SCREENCAST = 1 as Mode;

function decide(policy: object) {
  GLib.file_set_contents(GLib.getenv('KESTREL_POLICY')!, JSON.stringify(policy));
}

async function refusedScreenshot() {
  try {
    await call('org.gnome.Shell.Screenshot', '/org/gnome/Shell/Screenshot', 'org.gnome.Shell.Screenshot', 'Screenshot',
      new GLib.Variant('(bbs)', [false, false, '']), '(bs)');
    return false;
  } catch (error) {
    const failed = failureOf(error);
    return failed instanceof GLib.Error && failed.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.PERMISSION_DENIED);
  }
}

async function opens(mode?: Mode) {
  await Main.screenshotUI.open(mode);
  await pause(400);
  const visible = Main.screenshotUI.visible;
  Main.screenshotUI.close(true);
  return visible;
}

export async function run() {
  try {
    decide({'screen-capture': {screenshots: false, recording: false}});
    await eventually(async () => !await opens(), 'the screenshot tool stays closed while the organization turns screenshots off');
    require(showsText(SCREENSHOTS_OFF), 'and says why');
    require(!await opens(SCREENCAST), 'recording the screen stays off too');
    require(await refusedScreenshot(), 'apps asking for a screenshot are refused');
    decide({'screen-capture': {recording: false}});
    await eventually(async () => opens(), 'screenshots work again once the organization allows them');
    await Main.screenshotUI.open();
    require(!Main.screenshotUI.panel.castButton.visible, 'the screenshot tool offers no recording while recording is off');
    Main.screenshotUI.close(true);
  } finally {
    decide({});
  }
}
