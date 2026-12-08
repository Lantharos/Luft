import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import type Meta from 'gi://Meta';
import St from 'gi://St';

import {withScheme} from '../apps/lib/palette.js';
import {labelled, shownStyled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {click, press, type} from '../lib/input/input.js';
import {fixture, outputLines, spawn, stop, waitForWindow} from '../lib/processes.js';
import {capture} from '../lib/screenshots.js';
import {settled, standsStill} from '../lib/wait.js';

const {require, eventually} = checks('alerts');
const DARK_WINDOW = '1d232b';
const OWN_TITLEBAR = 36;
const LIGHT_WINDOW = 'f4f2ee';
const ERRORS = {alreadyShown: 0, noButtons: 1, tooManyButtons: 2, duplicateRole: 3, invalidRole: 4};

type Role = 'normal' | 'default' | 'cancel' | 'destructive';

interface Alert {
  parent?: boolean;
  titlebar?: number;
  title?: string;
  message?: string;
  buttons?: [string, Role][];
  field?: [string, string];
  details?: string;
  late?: boolean;
}

const SAVE: Alert = {
  parent: true,
  title: 'Save changes to “Garden plan”?',
  message: 'Your changes will be lost if you don’t save them.',
  buttons: [['Don’t Save', 'destructive'], ['Cancel', 'cancel'], ['Save', 'default']],
};
const RENAME: Alert = {
  parent: true,
  title: 'Rename folder',
  buttons: [['Cancel', 'cancel'], ['Rename', 'default']],
  field: ['Photos 2026', 'Folder name'],
};
const FAILED: Alert = {
  title: 'Couldn’t sync your notes',
  message: 'The server closed the connection before the upload finished.',
  buttons: [['Try Again', 'default']],
  details: 'POST /v1/notes/sync 502\nupstream: connection reset by peer\nretry-after: 30',
};

function open(title: string, alerts: Alert[], color = DARK_WINDOW, decorations: 'client' | 'server' = 'client') {
  const argv = ['python3', fixture('clients', 'wayland', 'alertClient.py'), title, JSON.stringify(alerts), color, decorations];
  const process = spawn(argv, {flags: Gio.SubprocessFlags.STDOUT_PIPE});
  return {process, lines: outputLines(process)};
}

const sheet = () => shownStyled('kestrel-alert-sheet');
const standalone = () => shownStyled('kestrel-alert-standalone');
const titled = (title: string) => (alert: St.Widget | null) => alert?.accessible_name === title ? alert : null;

async function checkSheet() {
  const {process, lines} = open('Garden plan', [{...SAVE, titlebar: OWN_TITLEBAR}, RENAME]);
  const window = await waitForWindow('Garden plan');
  const view = await eventually(() => titled(SAVE.title!)(sheet()), 'a sheet slides out of the window it belongs to');
  require(window.get_compositor_private<Meta.WindowActor>().contains(view), 'the sheet moves with its window');
  await standsStill(view, 'the sheet finishes sliding out');
  require(Math.round(view.get_transformed_position()[1]) === window.get_frame_rect().y + OWN_TITLEBAR, 'the sheet starts where the app says its titlebar ends');
  require(!shownStyled('kestrel-alert-field'), 'a second alert for the same window waits its turn');
  await eventually(() => global.stage.key_focus === labelled('Save', view), 'the default button has focus');
  await withScheme('dark', async () => {
    await settled();
    await capture('alerts-sheet-dark');
  });

  press(Clutter.KEY_Escape);
  await eventually(() => lines.includes('chosen 0 1 '), 'Escape chooses the cancel button');
  const field = await eventually(() => shownStyled('kestrel-alert-field'), 'the waiting alert comes next');
  await eventually(() => global.stage.key_focus === (field as St.Entry).clutter_text, 'the field has focus');
  type('Trips');
  press(Clutter.KEY_Return);
  await eventually(() => lines.includes('chosen 1 1 Trips'), 'Enter in the field chooses the default button with its text');
  await eventually(() => !sheet(), 'the last sheet slides away');
  await stop(process);
}

async function checkKestrelTitlebar() {
  await withScheme('light', async () => {
    const {process} = open('Garden plan', [SAVE, RENAME], LIGHT_WINDOW, 'server');
    const window = await waitForWindow('Garden plan');
    const view = await eventually(() => sheet(), 'a sheet opens under a titlebar Kestrel draws');
    require(view.has_style_class_name('kestrel-alert-light'), 'the sheet takes the light titlebar\'s colour');
    await standsStill(view, 'the sheet finishes sliding out');
    require(Math.round(view.get_transformed_position()[1]) === window.get_frame_rect().y + window.get_titlebar_height(), 'the sheet starts under Kestrel\'s titlebar');
    await settled();
    await capture('alerts-sheet-light');
    press(Clutter.KEY_Escape);
    const field = await eventually(() => shownStyled('kestrel-alert-field'), 'the field alert follows');
    await settled();
    await capture('alerts-field-light');
    await stop(process);
    await eventually(() => !field.mapped, 'the sheet closes with its app');
  });
}

async function checkParentClosing() {
  const {process, lines} = open('Notes', [SAVE]);
  const window = await waitForWindow('Notes');
  await eventually(sheet, 'the sheet opens');
  window.delete(global.get_current_time());
  await eventually(() => lines.includes('cancelled 0'), 'closing the window cancels its sheet');
  await eventually(() => !sheet(), 'the sheet goes with its window');
  await stop(process);
}

async function checkStandalone() {
  const {process, lines} = open('Sync', [FAILED]);
  await eventually(() => titled(FAILED.title!)(standalone()), 'an alert without a window stands on its own');
  await settled();
  click(await eventually(() => labelled('Details', standalone()!), 'the alert has a Details toggle'));
  await eventually(() => shownStyled('kestrel-alert-details-text'), 'Details shows the text');
  await settled();
  await withScheme('dark', () => capture('alerts-standalone-dark'));
  await withScheme('light', () => capture('alerts-standalone-light'));
  press(Clutter.KEY_Escape);
  await eventually(() => lines.includes('cancelled 0'), 'Escape without a cancel button cancels');
  await eventually(() => !standalone(), 'the alert closes');
  await stop(process);
}

async function checkErrors() {
  const button: [string, Role] = ['OK', 'default'];
  const cases: [Alert, number, string][] = [
    [{title: 'Empty'}, ERRORS.noButtons, 'an alert without buttons'],
    [{buttons: Array.from({length: 7}, (_, index) => [`${index}`, 'normal'])}, ERRORS.tooManyButtons, 'an alert with seven buttons'],
    [{buttons: [button, button]}, ERRORS.duplicateRole, 'two default buttons'],
    [{buttons: [['Odd', 'odd' as Role]]}, ERRORS.invalidRole, 'a role that doesn’t exist'],
    [{buttons: [button], late: true}, ERRORS.alreadyShown, 'changing an alert after it shows'],
  ];
  for (const [alert, code, label] of cases) {
    const {process, lines} = open('Errors', [alert]);
    await eventually(() => lines.includes(`error ${code}`), `${label} is a protocol error`);
    await stop(process);
  }
}

export async function run() {
  await checkSheet();
  await checkKestrelTitlebar();
  await checkParentClosing();
  await checkStandalone();
  await checkErrors();
}
