import Clutter from 'gi://Clutter';
import {customise} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {labelled, named, shownStyled, styled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {click, press, type} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {settled, waitUntil} from '../lib/wait.js';
import {DESK, settings, shownWidgets, withWidgets} from './lib/widgets.js';

const {require, eventually} = checks('editing widgets');
const editing = () => named('kestrel-widgets-editing');
const placedKinds = () => (JSON.parse(settings.get_string('placed')) as {kind: string}[]).map(widget => widget.kind);

async function checkPicker() {
  click(labelled('Add widget', named('kestrel-customise')!)!);
  const picker = await waitUntil(() => named('kestrel-widgets-picker'), 'editing shows the widget picker');
  require(styled('kestrel-widgets-preview', picker).length > 1, 'the picker shows widgets in their sizes');
  await capture('widgets-editing');
  type('photo');
  await eventually(() => styled('kestrel-widgets-section', picker).length === 2, 'searching narrows the picker to matching widgets');
  await settled();
  await capture('widgets-picker-search');
  const before = placedKinds().length;
  click(styled('kestrel-widgets-preview', picker)[0]);
  await eventually(() => placedKinds().length === before + 1 && placedKinds().includes('photo'), 'clicking a widget in the picker adds it');
}

async function checkOptions() {
  await settled();
  click(shownWidgets().find(widget => widget.accessible_name === 'Analog clock')!);
  const dialog = await waitUntil(() => shownStyled('kestrel-widgets-options'), 'clicking a widget while editing opens its options');
  await settled();
  await capture('widgets-options');
  press(Clutter.KEY_Escape);
  await eventually(() => !dialog.mapped, 'Escape closes the options without keeping them');
}

export async function run() {
  await withWidgets(DESK, async () => {
    customise();
    await waitUntil(() => editing()?.opacity === 255, 'editing fades in');
    require(styled('kestrel-widgets-remove', editing()!).length === DESK.length, 'every widget gets a remove button');
    await checkPicker();
    await checkOptions();
    click(styled('kestrel-widgets-remove', editing()!)[0]);
    await eventually(() => placedKinds().length === DESK.length, "a widget's remove button takes it away");
    click(labelled('Done', named('kestrel-customise')!)!);
    await eventually(() => !editing(), 'Done leaves customising');
    await settled();
  });
}
