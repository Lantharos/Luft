import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { Fit } from '../../core/fit.js';
import { timeOf } from '../../core/format.js';
import { follow } from '../../core/live.js';
import { column, label, row, setText } from '../../core/text.js';
import { everyMinute } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';
import { type City, DEFAULT_CITIES } from './cities.js';
import { daytimeIn, offsetHours, offsetText, offsetWords } from './zones.js';

export const MOST_CITIES = 6;
const SHOWN = { small: 2, wide: 4, tall: 5, large: 6, 'extra-wide': 6 };
type Size = keyof typeof SHOWN;

interface Line {
  city: City;
  dot: St.Widget;
  offset: St.Label;
  time: St.Label;
  actor: Clutter.Actor;
}

function line(city: City, size: Size): Line {
  const dot = new St.Widget({ style_class: 'kestrel-widget-zone-dot', y_align: Clutter.ActorAlign.CENTER });
  const name = label('kestrel-widget-zone-city', { text: city.name, x_expand: true });
  const offset = label(size === 'wide' ? 'kestrel-widget-zone-offset' : 'kestrel-widget-caption');
  const time = label(`kestrel-widget-zone-time kestrel-widget-zone-time-${size}`);
  const actor = {
    small: () => column('kestrel-widget-zone-stack', [name, new Fit(time)]),
    tall: () => column('kestrel-widget-zone-stack', [row('kestrel-widget-zone', [name, offset]), new Fit(time)]),
    wide: () => row('kestrel-widget-zone', [dot, name, offset, new Fit(time, Clutter.ActorAlign.END)]),
    large: () => row('kestrel-widget-zone', [dot, column('kestrel-widget-zone-stack', [name, offset], { x_expand: true }), new Fit(time, Clutter.ActorAlign.END)]),
    'extra-wide': () => column('kestrel-widget-zone-column', [row('kestrel-widget-zone', [dot, name]), new Fit(time), offset], { x_expand: true, y_align: Clutter.ActorAlign.CENTER }),
  }[size]();
  return { city, dot, offset, time, actor };
}

export const worldClocks: WidgetKind = {
  id: 'world-clocks',
  name: () => t('widgets-world-clocks'),
  category: () => t('widgets-category-time'),
  sizes: Object.keys(SHOWN) as Size[],
  lockScreen: true,
  ground: 'tile',
  defaults: { cities: DEFAULT_CITIES },
  options: () => [{ type: 'cities', key: 'cities', label: t('widgets-world-clocks-cities'), most: MOST_CITIES }],
  create: ({ size: given, options, pace }) => {
    const size = given as Size;
    const lines = (options.cities as City[]).slice(0, SHOWN[size]).map(city => line(city, size));
    const across = size === 'extra-wide';
    const body = across
      ? row('kestrel-widget-body kestrel-widget-zones-across', lines.map(shown => shown.actor))
      : column(`kestrel-widget-body kestrel-widget-zones kestrel-widget-zones-${size}`, lines.map(shown => shown.actor), { y_align: Clutter.ActorAlign.CENTER });
    follow(body, pace, [everyMinute], () => {
      const now = new Date();
      for (const { city, dot, offset, time } of lines) {
        setText(time, timeOf(now, city.zone));
        setText(offset, size === 'large' ? offsetWords(city.zone, now) : offsetText(offsetHours(city.zone, now.getTime())));
        dot.style_class = `kestrel-widget-zone-dot ${daytimeIn(city.zone, now) ? 'day' : 'night'}`;
      }
    });
    return body;
  },
};
