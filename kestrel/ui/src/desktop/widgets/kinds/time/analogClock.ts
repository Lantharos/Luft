import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { formatter } from '../../core/format.js';
import { follow } from '../../core/live.js';
import type { Pace } from '../../core/pace.js';
import { column, label, row, setText } from '../../core/text.js';
import { everyMinute, everySecond } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';

const TICKS = 12;

function face(area: St.DrawingArea): void {
  area.connect('repaint', () => {
    const cr = area.get_context();
    const [width, height] = area.get_surface_size();
    const { red, green, blue } = area.get_theme_node().get_foreground_color();
    const radius = Math.min(width, height) / 2;
    const scale = radius / 64;
    cr.translate(width / 2, height / 2);
    cr.setSourceRGBA(red / 255, green / 255, blue / 255, 0.55);
    cr.setLineCap(1);
    cr.setLineWidth(2.5 * scale);
    for (let tick = 0; tick < TICKS; tick++) {
      const angle = tick / TICKS * 2 * Math.PI;
      const inner = radius - (tick % 3 === 0 ? 20 : 15) * scale;
      const outer = radius - 10 * scale;
      cr.moveTo(Math.sin(angle) * inner, -Math.cos(angle) * inner);
      cr.lineTo(Math.sin(angle) * outer, -Math.cos(angle) * outer);
    }
    cr.stroke();
    cr.$dispose();
  });
}

function hand(style: string, length: number, width: number, tail = 0): St.Widget {
  const made = new St.Widget({ style_class: `kestrel-widget-hand ${style}`, width, height: length + tail });
  made.set_pivot_point(0.5, length / (length + tail));
  return made;
}

function dialOf(dial: number, seconds: boolean, pace: Pace): St.Widget {
  const unit = dial / 128;
  const box = new St.Widget({ style_class: 'kestrel-widget-dial', layout_manager: new Clutter.FixedLayout(), width: dial, height: dial,
    x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
  const ticks = new St.DrawingArea({ style_class: 'kestrel-widget-ticks', width: dial, height: dial });
  face(ticks);
  const hours = hand('kestrel-widget-hand-hour', 28 * unit, 5 * unit);
  const minutes = hand('kestrel-widget-hand-minute', 42 * unit, 3.5 * unit);
  const second = seconds ? hand('kestrel-widget-hand-second', 44 * unit, 1.6 * unit, 8 * unit) : null;
  const pin = new St.Widget({ style_class: 'kestrel-widget-hand-pin', width: 8 * unit, height: 8 * unit });
  for (const child of [ticks, hours, minutes, ...second ? [second] : [], pin]) box.add_child(child);
  const centre = dial / 2;
  for (const child of [hours, minutes, ...second ? [second] : []])
    child.set_position(Math.round(centre - child.width / 2), Math.round(centre - child.pivot_point.y * child.height));
  pin.set_position(centre - pin.width / 2, centre - pin.height / 2);
  follow(box, pace, [second ? everySecond : everyMinute], () => {
    const now = new Date();
    const minute = now.getMinutes() + now.getSeconds() / 60;
    hours.rotation_angle_z = ((now.getHours() % 12) + minute / 60) * 30;
    minutes.rotation_angle_z = Math.floor(minute) * 6;
    if (second) {
      second.visible = !pace.saving;
      second.rotation_angle_z = now.getSeconds() * 6;
    }
  });
  return box;
}

function datePage(pace: Pace): Clutter.Actor {
  const weekday = label('kestrel-widget-title');
  const day = label('kestrel-widget-big');
  const month = label('kestrel-widget-caption');
  const page = column('kestrel-widget-clock-page', [weekday, day, month], { x_expand: true, y_align: Clutter.ActorAlign.CENTER });
  follow(page, pace, [everyMinute], () => {
    const now = new Date();
    setText(weekday, formatter({ weekday: 'long' }).format(now));
    setText(day, `${now.getDate()}`);
    setText(month, formatter({ month: 'long', year: 'numeric' }).format(now));
  });
  return page;
}

export const analogClock: WidgetKind = {
  id: 'analog-clock',
  name: () => t('widgets-analog-clock'),
  category: () => t('widgets-category-time'),
  sizes: ['small', 'wide', 'large'],
  lockScreen: true,
  ground: 'tile',
  defaults: { seconds: true },
  options: () => [{ type: 'switch', key: 'seconds', label: t('widgets-analog-clock-seconds') }],
  create: ({ size, width, height, options, pace }) => {
    const dial = dialOf(Math.min(width, height) * 0.76, !!options.seconds, pace);
    if (size !== 'wide') return dial;
    return row('kestrel-widget-body kestrel-widget-clock-beside', [dial, datePage(pace)]);
  },
};
