import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import type St from 'gi://St';
import {Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {existing, labelled, named, shown, styled} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {call} from '../lib/dbus.js';
import {click, moveTo, press, pressButton, releaseButton, type Point} from '../lib/input/input.js';
import {capture} from '../lib/screenshots.js';
import {pause, settled} from '../lib/wait.js';
import {lockAndWake, showPrompt, unlock} from './lib/shield.js';

const {require, eventually} = checks('lock screen editor');

const KEYS = ['lock-screen-clock', 'lock-screen-clock-size', 'lock-screen-date', 'lock-screen-material', 'lock-screen-transition', 'lock-screen-widgets',
  'lock-screen-clock-place', 'lock-screen-widgets-place', 'lock-screen-sign-in-place'];
const SHARES: Record<string, number> = {top: 0, middle: 0.5, bottom: 1, start: 0, center: 0.5, end: 1};
const DRAG_STEPS = 16;
const FOLLOW_SLACK = 4;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Arrangement {
  area: Rect;
  spotOf(part: string): Rect;
}

const shell = new Gio.Settings({schema_id: 'com.lantharos.kestrel'});
const editor = () => named('kestrel-lock-editor');
const popover = () => named('kestrel-customise-popover');
const inPopover = (text: string) => labelled(text, popover()!)!;
const time = () => existing('kestrel-lock-time', existing('kestrel-lock-editor')) as St.Label;
const showing = (text: string) => !!popover() && shown(labelled(text, popover()!)) && !styled('kestrel-lock-picture', popover()!).length;
const monument = () => existing('kestrel-monument', existing('kestrel-lock-editor'));
const arrangement = () => monument().layout_manager as unknown as Arrangement;
const lockMonitor = () => Main.layoutManager.primaryMonitor!;

function onStage(x: number, y: number): Point {
  const point = monument().apply_transform_to_point(new Graphene.Point3D({x, y, z: 0}));
  return [point.x, point.y];
}

function centerOf({x, y, width, height}: Rect): [number, number] {
  return [x + width / 2, y + height / 2];
}

function placeCenter(part: string, place: string): Point {
  const layout = arrangement();
  const {area} = layout;
  const {width, height} = layout.spotOf(part);
  const [row, column] = place.split('-');
  return onStage(area.x + (area.width - width) * SHARES[column] + width / 2, area.y + (area.height - height) * SHARES[row] + height / 2);
}

async function open() {
  await call('com.lantharos.Kestrel', '/com/lantharos/Kestrel/Appearance', 'com.lantharos.Kestrel.Appearance', 'Customise', new GLib.Variant('(s)', ['lock']));
  await eventually(() => shown(editor()) && editor()!.opacity === 255, 'Settings opens the lock screen editor');
  await settled();
}

async function tapClock() {
  click(time());
  await eventually(() => showing('Date below'), 'clicking the clock opens its styles', 15000);
  await eventually(() => styled('kestrel-lock-frame', editor()!).some(frame => frame.has_style_pseudo_class('checked')), 'the clicked part stays outlined');
  await settled();
  await capture('lock-editor');
  const before = time().style;
  click(styled('kestrel-lock-face', popover()!)[1]);
  await eventually(() => time().style !== before, 'picking another face changes the clock');
  require(shell.get_string('lock-screen-clock') === 'monument', 'the lock screen keeps its clock until the edit is done');
  await settled();
  click(inPopover('Date below'));
  await capture('lock-editor-clock');
}

async function pick(part: string, choice: string, name: string, opener: Clutter.Actor) {
  await settled();
  click(opener);
  await eventually(() => showing(choice), `picking the ${part} shows its choices beside it`, 15000);
  await settled();
  click(inPopover(choice));
  await capture(name);
}

function emptyPoint(): Point {
  const {x, y, width, height} = lockMonitor();
  return [x + width * 0.9, y + height * 0.4];
}

async function letGo() {
  click(emptyPoint());
  await eventually(() => !popover() && !styled('kestrel-lock-frame', editor()!).some(frame => frame.has_style_pseudo_class('checked')),
    'clicking the picture lets go of what was picked');
  moveTo(time());
  await settled();
  moveTo(emptyPoint());
  await settled();
  await capture('lock-editor-nothing-picked');
}

function underPointer(part: string, [pointerX, pointerY]: Point) {
  const handle = existing(part === 'clock' ? 'kestrel-lock-time' : 'kestrel-lock-sign-in', editor()!);
  const [middleX, middleY] = centerOf(arrangement().spotOf(part));
  const [x, y] = onStage(middleX + handle.translation_x, middleY + handle.translation_y);
  return Math.hypot(x - pointerX, y - pointerY) <= FOLLOW_SLACK;
}

function outlineFollows(part: string) {
  const handle = existing(part === 'clock' ? 'kestrel-lock-time' : 'kestrel-lock-sign-in', editor()!);
  const outlined = styled('kestrel-lock-frame', editor()!).filter(frame => frame.has_style_pseudo_class('hover'));
  return outlined.length === 1 && outlined[0].translation_x === handle.translation_x && outlined[0].translation_y === handle.translation_y;
}

async function move(part: string, place: string, shot: string | null = null) {
  const [x, y] = onStage(...centerOf(arrangement().spotOf(part)));
  const [toX, toY] = placeCenter(part, place);
  moveTo([x, y]);
  pressButton();
  for (let step = 1; step <= DRAG_STEPS; step++) {
    moveTo([x + (toX - x) * step / DRAG_STEPS, y + (toY - y) * step / DRAG_STEPS]);
    await pause(20);
  }
  await eventually(() => underPointer(part, [toX, toY]), `the ${part} stays under the pointer while it's dragged`);
  await eventually(() => outlineFollows(part), `the ${part}'s outline moves with it`);
  if (shot) await capture(shot);
  releaseButton();
  await settled();
}

async function arrange() {
  await move('clock', 'bottom-start', 'lock-editor-arranging');
  await move('signIn', 'middle-center');
  await shrinkClock();
  await capture('lock-editor-arranged');
}

async function shrinkClock() {
  const knob = styled('kestrel-lock-size-knob', editor()!)[0];
  const [x, y] = knob.get_transformed_position();
  const from: Point = [x + knob.get_transformed_size()[0] / 2, y + knob.get_transformed_size()[1] / 2];
  moveTo(from);
  pressButton();
  for (let step = 1; step <= DRAG_STEPS; step++) {
    moveTo([from[0], from[1] - 120 * step / DRAG_STEPS]);
    await pause(20);
  }
  releaseButton();
  await settled();
}

function within(actor: Clutter.Actor, [left, right]: [number, number], [top, bottom]: [number, number]) {
  const {x, y, width, height} = lockMonitor();
  const [actorX, actorY] = actor.get_transformed_position();
  const [actorWidth, actorHeight] = actor.get_transformed_size();
  const [middleX, middleY] = [(actorX - x + actorWidth / 2) / width, (actorY - y + actorHeight / 2) / height];
  return middleX >= left && middleX <= right && middleY >= top && middleY <= bottom;
}

async function checkLockScreen() {
  await lockAndWake();
  try {
    const lockTime = () => existing('kestrel-lock-time', styled('kestrel-lock')[0]);
    await eventually(() => within(lockTime(), [0, 0.4], [0.55, 1]), 'the lock screen shows its clock where the editor put it');
    await capture('lock-screen-arranged');
    await showPrompt();
    await eventually(() => within(existing('kestrel-auth'), [0.35, 0.65], [0.3, 0.7]), 'the unlock prompt asks where the editor put the sign-in area');
    await capture('unlock-prompt-moved');
  } finally {
    await unlock();
  }
}

async function cancel() {
  await open();
  click(time());
  await eventually(() => !!popover(), 'clicking the clock picks it');
  press(Clutter.KEY_Escape);
  await eventually(() => !popover() && !!editor(), 'Escape first lets go of the clock');
  press(Clutter.KEY_Escape);
  await eventually(() => !editor(), 'and then closes the editor');
  require(shell.get_string('lock-screen-clock') === 'centered', 'closing without Done keeps the lock screen as it was');
}

export async function run() {
  try {
    await open();
    await tapClock();
    await pick('sign-in area', 'Maris', 'lock-editor-glass', existing('kestrel-lock-sign-in', editor()!));
    await pick('picture', 'Wallpaper', 'lock-editor-picture', existing('kestrel-lock-picture-button'));
    await pick('widgets', 'Moon', 'lock-editor-widgets', existing('kestrel-lock-widgets', editor()!));
    await letGo();
    await arrange();
    click(labelled('Done', existing('kestrel-customise'))!);
    await eventually(() => !editor(), 'Done closes the editor');
    require(shell.get_string('lock-screen-clock') === 'centered' && shell.get_string('lock-screen-material') === 'maris', 'Done keeps the edited look');
    require(shell.get_strv('lock-screen-widgets').at(-1) === 'moon-phase', 'a widget added in the editor joins the lock screen');
    require(shell.get_string('lock-screen-clock-place') === 'bottom-start' && shell.get_string('lock-screen-sign-in-place') === 'middle-center',
      'Done keeps where the clock and the sign-in area were moved');
    require(shell.get_double('lock-screen-clock-size') < 0.6, 'dragging the clock\'s knob keeps it smaller');
    await checkLockScreen();
    await cancel();
  } finally {
    if (editor()) press(Clutter.KEY_Escape);
    for (const key of KEYS) shell.reset(key);
  }
}
