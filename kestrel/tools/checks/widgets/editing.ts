import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import {customise} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {labelled, named, shown, shownStyled, styled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {click, moveTo, press, pressButton, releaseButton, type, type Point} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {pause, settled, waitUntil} from '../lib/wait.js';
import {DESK, settings, shownWidgets, withWidgets} from './lib/widgets.js';

const {require, eventually} = checks('editing widgets');
const editing = () => named('kestrel-widgets-editing');
const placedKinds = () => (JSON.parse(settings.get_string('placed')) as {kind: string}[]).map(widget => widget.kind);

const bottomRight = (actor: Clutter.Actor): Point => {
  const [x, y] = actor.get_transformed_position();
  const [width, height] = actor.get_transformed_size();
  return [x + width, y + height];
};

async function checkResize() {
  const before = settings.get_string('placed');
  const knobs = styled('kestrel-widgets-knob', editing()!);
  const top = Math.min(...knobs.map(knob => knob.get_transformed_position()[1]));
  const knob = knobs.filter(candidate => candidate.get_transformed_position()[1] < top + candidate.height)
    .reduce((right, next) => next.get_transformed_position()[0] > right.get_transformed_position()[0] ? next : right);
  const [x, y] = bottomRight(knob);
  const start: Point = [x - knob.width / 2, y - knob.height / 2];
  moveTo(start);
  pressButton();
  moveTo([start[0] + 30, start[1] + 30]);
  const ghosts = await waitUntil(() => styled('kestrel-widgets-ghost', editing()!).length > 1 ? styled('kestrel-widgets-ghost', editing()!) : null,
    "dragging a widget's knob shows every size it snaps to");
  const distance = (ghost: Clutter.Actor) => Math.hypot(bottomRight(ghost)[0] - start[0], bottomRight(ghost)[1] - start[1]);
  const [toX, toY] = bottomRight(ghosts.reduce((far, ghost) => distance(ghost) > distance(far) ? ghost : far));
  for (let step = 1; step <= 10; step++) {
    moveTo([start[0] + (toX - 20 - start[0]) * step / 10, start[1] + (toY - 20 - start[1]) * step / 10]);
    await pause(20);
  }
  await settled();
  await capture('widgets-resizing');
  releaseButton();
  await eventually(() => settings.get_string('placed') !== before, 'letting go of the knob snaps the widget to that size');
  await settled();
}

async function checkPicker() {
  click(labelled('Add widget', named('kestrel-customise')!)!);
  const picker = await waitUntil(() => named('kestrel-widgets-picker'), 'editing shows the widget picker');
  require(styled('kestrel-widgets-preview', picker).length > 1, 'the library shows widgets');
  await capture('widgets-editing');
  type('photo');
  await eventually(() => styled('kestrel-widgets-preview', picker).length === 2, 'searching narrows the picker to matching widgets');
  await settled();
  await capture('widgets-picker-search');
  const before = placedKinds().length;
  click(styled('kestrel-widgets-preview', picker)[0]);
  await eventually(() => placedKinds().length === before + 1 && placedKinds().includes('photo'), 'clicking a widget in the picker adds it');
}

function inPopover(actor: Clutter.Actor): boolean {
  for (let parent = actor.get_parent(); parent; parent = parent.get_parent()) if (parent.name === 'kestrel-customise-popover') return true;
  return false;
}

async function checkOptions() {
  click(named('kestrel-widgets-add')!);
  await eventually(() => !named('kestrel-widgets-picker'), 'Add widget closes the library again');
  await settled();
  click(shownWidgets().find(widget => widget.accessible_name === 'Analog clock')!);
  const options = await waitUntil(() => shownStyled('kestrel-widgets-options'), 'clicking a widget while editing opens its options beside it');
  require(inPopover(options), "a widget's options open in a popover");
  await settled();
  await capture('widgets-options');
  const glass = new Gio.Settings({schema_id: 'com.lantharos.kestrel.glass'});
  click(labelled('More…', options)!);
  const sheet = await waitUntil(() => shown(named('kestrel-customise-sheet')) ? named('kestrel-customise-sheet') : null, "a widget's More… opens the glass widgets are made of");
  click(labelled('Niko', sheet)!);
  await eventually(() => glass.get_string('widgets') === 'niko', 'widgets take the glass picked');
  await settled();
  await capture('widgets-glass');
  click(labelled('Luca', sheet)!);
  await eventually(() => glass.get_string('widgets') === 'luca', 'and Luca puts it back');
  press(Clutter.KEY_Escape);
  await eventually(() => !sheet.mapped, 'Escape closes the sheet');
  const clock = () => shownWidgets().find(widget => widget.accessible_name === 'Analog clock')!;
  click(clock());
  const again = await waitUntil(() => shownStyled('kestrel-widgets-options'), 'the options open again');
  await settled();
  click(labelled('Plain', again)!);
  await eventually(() => clock().has_style_class_name('kestrel-widget-plain'), 'choosing Plain takes the glass off only that widget straight away');
  press(Clutter.KEY_Escape);
  await eventually(() => !again.mapped, 'Escape closes the options again');
  await settled();
  require(shownWidgets().filter(widget => widget.has_style_class_name('kestrel-widget-plain')).length === 1, 'the other widgets keep their glass');
}

export async function run() {
  await withWidgets(DESK, async () => {
    customise();
    await waitUntil(() => editing()?.opacity === 255, 'editing fades in');
    require(styled('kestrel-widgets-remove', editing()!).length === DESK.length, 'every widget gets a remove button');
    const [widgetX, widgetY] = bottomRight(shownWidgets()[0]);
    moveTo([widgetX - 40, widgetY - 40]);
    await settled();
    await capture('widgets-hover');
    await checkResize();
    await checkPicker();
    await checkOptions();
    click(styled('kestrel-widgets-remove', editing()!)[0]);
    await eventually(() => placedKinds().length === DESK.length, "a widget's remove button takes it away");
    click(labelled('Done', named('kestrel-customise')!)!);
    await eventually(() => !editing(), 'Done leaves customising');
    await settled();
  });
}
