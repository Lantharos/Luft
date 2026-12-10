import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { BarLevel } from '../../../../shared/widgets/barLevel.js';
import { Fit } from '../../core/fit.js';
import { follow } from '../../core/live.js';
import { column, keyedRows, label, row, setText, spacer } from '../../core/text.js';
import { every } from '../../core/ticker.js';
import type { WidgetContext, WidgetKind } from '../../core/types.js';
import { type Drive, driveNews, homeRoom, otherDrives, type Room } from './drives.js';
import { Shares } from './shares.js';
import { OTHER_COLOUR, type Use, usage } from './usage.js';

const CHECK_EVERY_S = 600;
const LEGEND = { wide: 3, large: 7, 'extra-wide': 4 };
const MOST_DRIVES = 2;

const freeOf = (room: Room) => t('widgets-storage-free-of', { size: GLib.format_size(room.size) });

function uses(measured: readonly Use[], room: Room): Use[] {
  const used = room.size - room.free;
  const known = measured.filter(use => use.bytes > 0);
  const other = Math.max(0, used - known.reduce((sum, use) => sum + use.bytes, 0));
  return [...known, { name: 'widgets-storage-other', bytes: other, colour: OTHER_COLOUR }];
}

function useRow(use: Use, listed: boolean): Clutter.Actor {
  const dot = new St.Widget({ style_class: `kestrel-widget-share-dot share-${use.colour}`, y_align: Clutter.ActorAlign.CENTER });
  const name = label(listed ? 'kestrel-widget-share-name' : 'kestrel-widget-caption', { text: t(use.name), x_expand: listed });
  const size = label(listed ? 'kestrel-widget-share-size' : 'kestrel-widget-caption', { text: GLib.format_size(use.bytes) });
  return row('kestrel-widget-share', [dot, name, size]);
}

function driveRow(drive: Drive): Clutter.Actor {
  const bar = new BarLevel({ style_class: 'kestrel-slider kestrel-widget-bar', x_expand: true });
  bar.value = 1 - drive.free / drive.size;
  const name = row('kestrel-widget-share', [new St.Icon({ gicon: drive.icon, style_class: 'kestrel-widget-drive-icon' }), label('kestrel-widget-share-name', { text: drive.name, x_expand: true })]);
  return column('kestrel-widget-drive', [name, bar, label('kestrel-widget-caption', { text: t('widgets-storage-free', { size: GLib.format_size(drive.free) }) })]);
}

function small({ pace, firstContent }: WidgetContext): Clutter.Actor {
  const track = new BarLevel({ style_class: 'kestrel-slider kestrel-widget-bar', x_expand: true });
  const free = label('kestrel-widget-level');
  const total = label('kestrel-widget-caption');
  const body = column('kestrel-widget-body', [track, spacer(), new Fit(free), total]);
  firstContent(follow(body, pace, [every(CHECK_EVERY_S)], async () => {
    const room = await homeRoom();
    track.value = room.size ? 1 - room.free / room.size : 0;
    setText(free, GLib.format_size(room.free));
    setText(total, freeOf(room));
  }));
  return body;
}

export const storage: WidgetKind = {
  id: 'storage',
  name: () => t('widgets-storage'),
  category: () => t('widgets-category-system'),
  sizes: ['small', 'wide', 'large', 'extra-wide'],
  lockScreen: false,
  ground: 'tile',
  defaults: {},
  create: context => {
    const { size, pace, firstContent } = context;
    if (size === 'small') return small(context);
    const across = size === 'extra-wide';
    const listed = size === 'large';
    const free = label('kestrel-widget-level');
    const total = label('kestrel-widget-caption', { y_align: Clutter.ActorAlign.END });
    const bar = new Shares();
    const legend = listed ? column('kestrel-widget-shares-list') : row('kestrel-widget-shares-legend');
    const drives = column('kestrel-widget-drives', [], { visible: false });
    const room = column('kestrel-widget-storage-room', [row('kestrel-widget-storage-head', [new Fit(free), total]), bar.actor, listed ? legend : spacer(), listed ? spacer() : legend],
      { x_expand: true });
    const body = row('kestrel-widget-body kestrel-widget-storage', [room, drives]);
    let shownRoom: Room | null = null;
    let measured: readonly Use[] = [];
    let destroyed = false;
    body.connect('destroy', () => (destroyed = true));
    const showUses = keyedRows<Use>(legend, shown => shown.map(use => `${use.name}${use.bytes}`).join(), use => useRow(use, listed));
    const showDrives = keyedRows<Drive>(drives, shown => shown.map(drive => `${drive.name}${drive.free}${drive.size}`).join(), driveRow);
    const show = () => {
      if (!shownRoom?.size) return;
      const all = uses(measured, shownRoom);
      bar.shares = all.map(use => ({ part: use.bytes / shownRoom!.size, colour: use.colour }));
      showUses([...all].sort((a, b) => b.bytes - a.bytes).slice(0, LEGEND[size as keyof typeof LEGEND]));
    };
    firstContent(follow(body, pace, across ? [every(CHECK_EVERY_S), driveNews] : [every(CHECK_EVERY_S)], async () => {
      shownRoom = await homeRoom();
      setText(free, GLib.format_size(shownRoom.free));
      setText(total, freeOf(shownRoom));
      show();
      void usage().then(found => {
        if (destroyed) return;
        measured = found;
        show();
      });
      if (!across) return;
      const others = (await otherDrives()).slice(0, MOST_DRIVES);
      if (destroyed) return;
      drives.visible = others.length > 0;
      showDrives(others);
    }));
    return body;
  },
};
