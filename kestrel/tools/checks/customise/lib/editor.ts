import Clutter from 'gi://Clutter';
import {customise} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {labelled, named, shown, styled} from '../../lib/actors.js';
import {checks} from '../../lib/check.js';
import {click, press} from '../../lib/input/input.js';
import {capture} from '../../lib/screenshots.js';
import {settled, waitUntil} from '../../lib/wait.js';

export const {require, eventually} = checks('customising');

export const customising = () => named('kestrel-customise');
export const popover = () => named('kestrel-customise-popover');
export const inPopover = (name: string) => popover() ? labelled(name, popover()!) : null;
export const tiles = () => styled('kestrel-lock-choice', popover()!).filter(tile => tile.accessible_name);
export const checkedRing = () => styled('kestrel-edit-ring', customising()!).some(ring => ring.has_style_pseudo_class('checked'));
export const sheet = () => shown(named('kestrel-customise-sheet')) ? named('kestrel-customise-sheet') : null;
export const inSheet = (name: string) => sheet() ? labelled(name, sheet()!) : null;

export async function open() {
  customise();
  await eventually(() => shown(customising()), 'Customise opens');
  await settled();
  require(!popover(), 'nothing is picked when customising starts');
}

export async function deselect() {
  press(Clutter.KEY_Escape);
  await eventually(() => !popover() && !checkedRing(), 'Escape lets go of what was picked');
}

/** Whether the open popover sits beside an actor, within a short reach of it. */
export function beside(target: Clutter.Actor): boolean {
  const [x, y] = target.get_transformed_position();
  const [width, height] = target.get_transformed_size();
  const [left, top] = popover()!.get_transformed_position();
  const [across, down] = popover()!.get_transformed_size();
  const reach = 24;
  return left < x + width + reach && left + across > x - reach && top < y + height + reach && top + down > y - reach;
}

/** Whether an actor draws at its own size on whole pixels, so its text is as sharp as anywhere else. */
export function drawnSharp(actor: Clutter.Actor): boolean {
  const scale = actor.get_real_resource_scale();
  const whole = (value: number) => Math.abs(value * scale - Math.round(value * scale)) < 0.01;
  const [x, y] = actor.get_transformed_position();
  const [width, height] = actor.get_transformed_size();
  return whole(x) && whole(y) && Math.abs(width - actor.width) < 0.01 && Math.abs(height - actor.height) < 0.01;
}

export async function openMore(label: string, shot: string) {
  click(inPopover('More…')!);
  await waitUntil(sheet, label);
  await settled();
  require(drawnSharp(sheet()!), `${label}, drawn at full size on whole pixels`);
  await capture(shot);
}

export async function closeSheet() {
  press(Clutter.KEY_Escape);
  await eventually(() => !sheet(), 'Escape closes the sheet');
}

export async function cancel() {
  click(labelled('Cancel', customising()!)!);
  await waitUntil(() => !customising(), 'Cancel leaves customising');
}
