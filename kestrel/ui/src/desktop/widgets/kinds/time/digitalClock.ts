import Clutter from 'gi://Clutter';

import { t } from '../../../../shared/i18n/index.js';
import { Fit } from '../../core/fit.js';
import { clockOf, formatter, timeOf } from '../../core/format.js';
import { follow } from '../../core/live.js';
import { column, label, row, setText, spacer } from '../../core/text.js';
import { everyMinute } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';
import { type City, DEFAULT_CITIES } from './cities.js';
import { offsetHours, offsetText } from './zones.js';

const MOST_CITIES = 3;

function cityTimes(cities: readonly City[], centred: boolean) {
  const align = centred ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.START;
  const shown = cities.slice(0, MOST_CITIES).map(city => {
    const time = label('kestrel-widget-clock-city-time');
    const offset = label('kestrel-widget-caption', { x_align: align });
    const actor = column('kestrel-widget-clock-city', [label('kestrel-widget-caption', { text: city.name, x_align: align }), new Fit(time, align), offset], { x_expand: true, y_align: Clutter.ActorAlign.CENTER });
    return { city, time, offset, actor };
  });
  const update = (now: Date) => {
    for (const { city, time, offset } of shown) {
      setText(time, timeOf(now, city.zone));
      setText(offset, offsetText(offsetHours(city.zone, now.getTime())));
    }
  };
  return { actors: shown.map(city => city.actor), update };
}

export const digitalClock: WidgetKind = {
  id: 'digital-clock',
  name: () => t('widgets-digital-clock'),
  category: () => t('widgets-category-time'),
  sizes: ['small', 'wide', 'large', 'extra-wide'],
  lockScreen: true,
  ground: 'tile',
  defaults: { cities: DEFAULT_CITIES.slice(1) },
  options: () => [{ type: 'cities', key: 'cities', label: t('widgets-digital-clock-cities'), most: MOST_CITIES }],
  create: ({ size, options, pace }) => {
    const small = size === 'small';
    const large = size === 'large';
    const time = label(`kestrel-widget-clock-time kestrel-widget-clock-${size}`);
    const period = label(`kestrel-widget-clock-period kestrel-widget-clock-period-${size}`, { y_align: Clutter.ActorAlign.END });
    const date = label('kestrel-widget-clock-date', { x_align: large ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.START });
    const face = new Fit(row('kestrel-widget-clock-face', [time, period]), large ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.START);
    const cities = cityTimes(small || size === 'wide' ? [] : options.cities as City[], large);
    const clock = small ? [date, spacer(), face] : [spacer(), face, date, spacer()];
    const body = size === 'extra-wide'
      ? row('kestrel-widget-body kestrel-widget-clock-across', [column('kestrel-widget-clock', clock, { x_expand: true }), ...cities.actors])
      : column('kestrel-widget-body kestrel-widget-clock', [...clock, row('kestrel-widget-clock-cities', cities.actors, { visible: !!cities.actors.length })],
        { y_align: Clutter.ActorAlign.FILL });
    follow(body, pace, [everyMinute], () => {
      const now = new Date();
      const shown = clockOf(now);
      setText(time, shown.time);
      setText(period, shown.period);
      period.visible = !!shown.period;
      setText(date, formatter(small ? { weekday: 'long' } : { weekday: 'long', day: 'numeric', month: 'long' }).format(now));
      cities.update(now);
    });
    return body;
  },
};
