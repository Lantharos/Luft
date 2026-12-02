import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { Fit } from '../../core/fit.js';
import { timeOf } from '../../core/format.js';
import { follow } from '../../core/live.js';
import { column, label, row, setText } from '../../core/text.js';
import { everyMinute } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';
import { type City, DEFAULT_CITIES } from './cities.js';

const DAY_FROM = 7;
const DAY_UNTIL = 19;
const SHOWN = { small: 2, wide: 4 } as const;

function offsetHours(zone: string, now: number): number {
  const there = GLib.TimeZone.new_identifier(zone)!;
  const here = GLib.TimeZone.new_local();
  const seconds = Math.floor(now / 1000);
  const offset = (tz: GLib.TimeZone) => tz.get_offset(tz.find_interval(GLib.TimeType.UNIVERSAL, seconds));
  return (offset(there) - offset(here)) / 3600;
}

function hourIn(zone: string, now: Date): number {
  return Number(new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone: zone }).format(now));
}

function offsetText(hours: number): string {
  if (hours === 0) return t('widgets-world-clocks-same');
  const sign = hours > 0 ? '+' : '−';
  const whole = Math.abs(hours);
  return `${sign}${Number.isInteger(whole) ? whole : whole.toFixed(1)}`;
}

export const worldClocks: WidgetKind = {
  id: 'world-clocks',
  name: () => t('widgets-world-clocks'),
  category: () => t('widgets-category-time'),
  sizes: ['small', 'wide'],
  lockScreen: true,
  ground: 'tile',
  defaults: { cities: DEFAULT_CITIES },
  options: () => [{ type: 'cities', key: 'cities', label: t('widgets-world-clocks-cities'), most: 4 }],
  create: ({ size, options, pace }) => {
    const wide = size === 'wide';
    const cities = (options.cities as City[]).slice(0, SHOWN[wide ? 'wide' : 'small']);
    const lines = cities.map(city => {
      const dot = new St.Widget({ style_class: 'kestrel-widget-zone-dot', y_align: Clutter.ActorAlign.CENTER });
      const name = label('kestrel-widget-zone-city', { text: city.name, x_expand: true });
      const offset = label('kestrel-widget-zone-offset');
      const time = label(`kestrel-widget-zone-time kestrel-widget-zone-time-${size}`);
      const actor = wide ? row('kestrel-widget-zone', [dot, name, offset, new Fit(time, Clutter.ActorAlign.END)]) : column('kestrel-widget-zone-stack', [name, new Fit(time)]);
      return { city, dot, offset, time, actor };
    });
    const body = column('kestrel-widget-body kestrel-widget-zones', lines.map(line => line.actor), { y_align: Clutter.ActorAlign.CENTER });
    follow(body, pace, [everyMinute], () => {
      const now = new Date();
      for (const { city, dot, offset, time } of lines) {
        setText(time, timeOf(now, city.zone));
        if (!wide) continue;
        setText(offset, offsetText(offsetHours(city.zone, now.getTime())));
        const hour = hourIn(city.zone, now);
        dot.style_class = `kestrel-widget-zone-dot ${hour >= DAY_FROM && hour < DAY_UNTIL ? 'day' : 'night'}`;
      }
    });
    return body;
  },
};
