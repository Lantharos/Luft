import Clutter from 'gi://Clutter';

import { calendarEvents } from '../../../../shared/calendar/events.js';
import { t } from '../../../../shared/i18n/index.js';
import { Fit } from '../../core/fit.js';
import { daysBetween, formatter, lengthOf } from '../../core/format.js';
import { follow } from '../../core/live.js';
import { column, label, setText, spacer, wrapped } from '../../core/text.js';
import { everyMinute } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';
import { calendarNews } from './feed.js';

const LOOKED_AT = 200;

export interface Target { title: string; date: number; eventId?: string; }

function followed(target: Target): Target {
  if (!target.eventId) return target;
  const event = calendarEvents().upcoming(new Date(), LOOKED_AT).find(candidate => candidate.id === target.eventId);
  return event ? { title: event.title, date: event.start.getTime(), eventId: event.id } : target;
}

export const countdown: WidgetKind = {
  id: 'countdown',
  name: () => t('widgets-countdown'),
  category: () => t('widgets-category-calendar'),
  sizes: ['small', 'wide'],
  lockScreen: false,
  ground: 'tile',
  defaults: { target: null },
  options: () => [{ type: 'text', key: 'title', label: t('widgets-countdown-what'), placeholder: t('widgets-countdown-placeholder') },
    { type: 'moment', key: 'target', label: t('widgets-countdown-when') }],
  create: ({ options, pace }) => {
    const stored = options.target as Target | null;
    if (!stored) return column('kestrel-widget-body', [spacer(), wrapped('kestrel-widget-caption', t('widgets-countdown-pick')), spacer()]);
    const what = label('kestrel-widget-caption');
    const count = label('kestrel-widget-huge');
    const unit = label('kestrel-widget-caption');
    const body = column('kestrel-widget-body', [what, spacer(), new Fit(count), unit], { y_align: Clutter.ActorAlign.FILL });
    follow(body, pace, [everyMinute, calendarNews], () => {
      const target = followed({ ...stored, title: (options.title as string | undefined) || stored.title });
      const now = new Date();
      const date = new Date(target.date);
      const days = daysBetween(now, date);
      setText(what, target.title || formatter({ day: 'numeric', month: 'long' }).format(date));
      if (days > 0) {
        setText(count, days.toLocaleString());
        setText(unit, t('widgets-countdown-days', { days }));
      } else {
        const left = date.getTime() - now.getTime();
        setText(count, left > 0 ? lengthOf(left) : t('widgets-countdown-today'));
        setText(unit, '');
      }
    });
    return body;
  },
};
