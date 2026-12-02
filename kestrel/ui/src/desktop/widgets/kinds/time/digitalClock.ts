import Clutter from 'gi://Clutter';

import { t } from '../../../../shared/i18n/index.js';
import { clockOf, formatter } from '../../core/format.js';
import { follow } from '../../core/live.js';
import { column, label, row, setText, spacer } from '../../core/text.js';
import { everyMinute } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';

export const digitalClock: WidgetKind = {
  id: 'digital-clock',
  name: () => t('widgets-digital-clock'),
  category: () => t('widgets-category-time'),
  sizes: ['small', 'wide', 'large'],
  lockScreen: true,
  ground: 'tile',
  defaults: {},
  create: ({ size, pace }) => {
    const small = size === 'small';
    const time = label(`kestrel-widget-clock-time kestrel-widget-clock-${size}`);
    const period = label(`kestrel-widget-clock-period kestrel-widget-clock-period-${size}`, { y_align: Clutter.ActorAlign.END });
    const date = label(small ? 'kestrel-widget-caption' : 'kestrel-widget-clock-date');
    const face = row('kestrel-widget-clock-face', [time, period]);
    const body = column(`kestrel-widget-body kestrel-widget-clock`, small ? [date, spacer(), face] : [spacer(), face, date, spacer()],
      { y_align: Clutter.ActorAlign.FILL });
    if (size === 'large') for (const text of [face, date]) text.x_align = Clutter.ActorAlign.CENTER;
    follow(body, pace, [everyMinute], () => {
      const now = new Date();
      const shown = clockOf(now);
      setText(time, shown.time);
      setText(period, shown.period);
      period.visible = !!shown.period;
      setText(date, formatter(small ? { weekday: 'long' } : { weekday: 'long', day: 'numeric', month: 'long' }).format(now));
    });
    return body;
  },
};
